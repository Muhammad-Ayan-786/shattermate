import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { Game } from '../src/core/game'
import { CODE_LENGTH, hasBegun, LETTERS, PATIENCE, type Asking, type Closing, type FromServer, type OnlineMove, type Presence, type Reaction, type Reply, type RoomView, type Seated } from '../src/core/online'
import { recordOf } from '../src/core/record'
import type { Clock, Limit, Result, Side } from '../src/core/types'

/* The rooms and what may happen in them. No network code: a player is a Link that can be told things, and the time comes from outside. */

const MINUTE = 60_000
export const RULES = {
  rooms: 500,
  waiting: 30 * MINUTE,        // for a friend who never comes
  empty: 5 * MINUTE,           // both players are away
  finished: 10 * MINUTE,       // time for a rematch
  idle: 120 * MINUTE,          // nobody moves and no clock runs
}

export type Link = { tell: <E extends keyof FromServer>(event: E, ...data: Parameters<FromServer[E]>) => void }
/* Where somebody sits. The connection keeps it, and hands it back with every request. A rematch changes its side. */
export type Place = { room: Room; side: Side }
type Seat = {
  key: string; place: Place; link: Link | null
  since: number                // when they came, or when they went away
  gone: boolean                // left for good
  offered: number | null       // how many moves the game had when they last offered a draw
  spoke: number                // when they last reacted
}
type Room = {
  code: string; limit: Limit | null; seats: Record<Side, Seat | null>; game: Game | null
  touched: number              // the last move, or the end
  draw: Side | null; rematch: Side | null        // who asked
}
export type Placed = { ok: true; place: Place } & Seated

const SIDES = ['w', 'b'] as const
const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')
const no = <R extends string>(reason: R) => ({ ok: false as const, reason })
const DONE: Reply = { ok: true }
const newCode = () => Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')
const newKey = () => randomBytes(16).toString('base64url')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const free = ({ seats }: Room): Side | null => (seats.w ? (seats.b ? null : 'b') : 'w')

export class Rooms {
  private rooms = new Map<string, Room>()
  constructor(private now: () => number = Date.now) {}
  get size() { return this.rooms.size }

  /* ---- coming */

  create(limit: Limit | null, side: Side | 'any', link: Link): Placed | ReturnType<typeof no<'busy'>> {
    if (this.rooms.size >= RULES.rooms) return no('busy')
    const mine = side === 'any' ? (randomInt(2) ? 'w' : 'b') : side
    let code = newCode()
    while (this.rooms.has(code)) code = newCode()
    const room: Room = { code, limit, seats: { w: null, b: null }, game: null, touched: this.now(), draw: null, rematch: null }
    this.rooms.set(code, room)
    return this.sit(room, mine, newKey(), link)
  }

  /* What a friend sees before joining. It takes nothing, so a chat app may open the link. */
  look(code: string): Reply<{ limit: Limit | null; side: Side }> {
    const room = this.rooms.get(code)
    if (!room) return no('gone')
    const side = free(room)
    return side ? { ok: true, limit: room.limit, side } : no('full')
  }

  /* Asking again with the same key, because the first answer was lost, gives the same seat. */
  join(code: string, key: string, link: Link): Placed | ReturnType<typeof no<'gone' | 'full'>> {
    const room = this.rooms.get(code)
    if (!room) return no('gone')
    const again = this.back(code, key, link)
    if (again.ok) return again
    const side = free(room)
    if (!side) return no('full')
    const { place } = this.sit(room, side, key, link)
    this.begin(room)
    room.seats[other(side)]!.link?.tell('room', this.view(room, other(side)))
    return { ok: true, place, key, room: this.view(room, side) }
  }

  /* After a refresh or a lost connection. The newest window has the seat. */
  back(code: string, key: string, link: Link): Placed | ReturnType<typeof no<'gone'>> {
    const room = this.rooms.get(code), side = room && SIDES.find((s) => room.seats[s] && !room.seats[s].gone && same(room.seats[s].key, key))
    if (!room || !side) return no('gone')
    const seat = room.seats[side]!, old = seat.link
    seat.link = link
    if (old && old !== link) old.tell('replaced')
    if (!old) { seat.since = this.now(); this.tellPresence(room, side) }
    return { ok: true, place: seat.place, key, room: this.view(room, side) }
  }

  /* ---- playing */

  move(place: Place, link: Link, move: OnlineMove): Reply<{ clock: Clock | null }> {
    const at = this.playing(place, link)
    if (!at.ok) return at
    const { room, side } = place, { game } = at, now = this.now()
    if (move.by !== side) return no('not-your-turn')
    const message = { ...move, sentAt: now }, answer = game.play(message)       // the server's own time, never the player's
    if (!answer.ok) return answer
    room.touched = now
    if (room.draw === other(side)) this.askDraw(room, null)          // moving is an answer too
    const { clock } = answer.state
    room.seats[other(side)]!.link?.tell('move', { ...message, ...(clock && { clock }) })
    return { ok: true, clock }
  }

  resign(place: Place, link: Link): Reply {
    const at = this.playing(place, link)
    if (!at.ok) return at
    if (!hasBegun(at.game.state.moves.length)) return no('not-now')
    this.finish(place.room, { kind: 'resigned', winner: other(place.side) })
    return DONE
  }

  /* Offers a draw, or accepts the one that is offered. One offer for each time one has moved. */
  draw(place: Place, link: Link): Reply {
    const at = this.playing(place, link)
    if (!at.ok) return at
    const { room, side } = place, seat = room.seats[side]!, { moves } = at.game.state, mine = moves.filter((m) => m.by === side).length
    if (room.draw === other(side)) { this.finish(room, { kind: 'draw', reason: 'agreed' }); return DONE }
    if (room.draw || !hasBegun(moves.length) || seat.offered === mine) return no('not-now')
    seat.offered = mine
    this.askDraw(room, side)
    return DONE
  }
  decline(place: Place, link: Link): Reply {
    const at = this.playing(place, link)
    if (!at.ok) return at
    const { room, side } = place
    if (room.draw !== other(side)) return no('not-now')
    room.draw = null
    room.seats[side]!.link?.tell('draw', null)
    room.seats[other(side)]!.link?.tell('draw', 'declined')
    return DONE
  }

  /* The friend is there but does not move, and no clock will ever end it. */
  stopWaiting(place: Place, link: Link): Reply {
    const at = this.playing(place, link)
    if (!at.ok) return at
    const { room, side } = place, { state } = at.game
    if (state.turn === side || state.since !== null || this.now() - room.touched < PATIENCE.still) return no('not-now')
    if (hasBegun(state.moves.length)) this.finish(room, { kind: 'left', winner: side })
    else this.close(room, 'idle')
    return DONE
  }

  react(place: Place, link: Link, say: Reaction): Reply {
    const { room, side } = place, seat = room.seats[side]!, now = this.now()
    if (this.rooms.get(room.code) !== room || seat.link !== link) return no('gone')
    if (!room.game) return no('no-friend-yet')
    if (now - seat.spoke < PATIENCE.reaction) return no('too-many')
    seat.spoke = now
    room.seats[other(side)]!.link?.tell('reaction', say)
    return DONE
  }

  /* Asks for another game with the colours changed, or accepts it. */
  rematch(place: Place, link: Link): Reply {
    const { room, side } = place
    if (this.rooms.get(room.code) !== room || room.seats[side]!.link !== link) return no('gone')
    if (!room.game?.state.result || room.seats[other(side)]!.gone) return no('not-now')
    if (room.rematch !== other(side)) {
      room.rematch = side; room.touched = this.now()
      for (const s of SIDES) room.seats[s]!.link?.tell('rematch', this.asking(room.rematch, s))
      return DONE
    }
    const { w, b } = room.seats
    room.seats = { w: b, b: w }
    for (const s of SIDES) room.seats[s]!.place.side = s
    this.begin(room)
    for (const s of SIDES) room.seats[s]!.link?.tell('room', this.view(room, s))
    return DONE
  }

  /* ---- going */

  /* The connection ended. The seat is kept for a while. */
  away({ room, side }: Place, link: Link) {
    const seat = room.seats[side]!
    if (seat.link !== link || this.rooms.get(room.code) !== room) return                 // a newer window has it, or the room is gone
    seat.link = null; seat.since = this.now()
    this.tellPresence(room, side)
  }
  /* The player goes on purpose: a game that has begun is lost, and nobody has to wait. */
  leave({ room, side }: Place, link: Link) {
    const seat = room.seats[side]!, { game } = room
    if (seat.link !== link || this.rooms.get(room.code) !== room) return
    seat.link = null; seat.since = this.now(); seat.gone = true
    if (!game || (!game.state.result && !hasBegun(game.state.moves.length))) return this.close(room, 'called-off')
    if (!this.checkTime(room)) this.finish(room, { kind: 'left', winner: other(side) })
    if (room.seats[other(side)]!.gone) this.rooms.delete(room.code)
    else this.tellPresence(room, side)
  }

  /* Once a second: ends games whose time is up or whose player stayed away, and removes rooms nobody needs. */
  sweep() {
    const now = this.now()
    for (const room of this.rooms.values()) {
      this.checkTime(room)
      const { game } = room, idle = now - room.touched
      if (game && !game.state.result) {
        const lost = SIDES.find((s) => { const left = this.left(room, s); return left !== null && left <= 0 })
        if (lost && hasBegun(game.state.moves.length)) this.finish(room, { kind: 'left', winner: other(lost) })
        else if (lost) { this.close(room, 'called-off'); continue }
      }
      const state = game?.state, seats = SIDES.map((s) => room.seats[s]).filter((s) => s !== null)
      if (!state ? idle >= RULES.waiting
        : seats.every((s) => !s.link && now - s.since >= RULES.empty)
          || (state.result ? idle >= RULES.finished : state.since === null && idle >= RULES.idle)) this.close(room, 'idle')
    }
  }
  /* Before the server stops. */
  closeAll() { for (const room of this.rooms.values()) this.close(room, 'stopped') }

  /* ---- inside */

  private playing({ room, side }: Place, link: Link): { ok: true; game: Game } | ReturnType<typeof no<'gone' | 'moved-elsewhere' | 'no-friend-yet' | 'game-over'>> {
    if (this.rooms.get(room.code) !== room) return no('gone')
    if (room.seats[side]!.link !== link) return no('moved-elsewhere')
    if (!room.game) return no('no-friend-yet')
    return this.checkTime(room) || room.game.state.result ? no('game-over') : { ok: true, game: room.game }
  }
  private sit(room: Room, side: Side, key: string, link: Link): Placed {
    const place = { room, side }
    room.seats[side] = { key, place, link, since: this.now(), gone: false, offered: null, spoke: 0 }
    return { ok: true, place, key, room: this.view(room, side) }
  }
  private begin(room: Room) {
    const now = this.now()
    room.game = new Game(randomBytes(9).toString('base64url'), undefined, room.limit)
    room.game.run(true, now)
    room.touched = now; room.draw = room.rematch = null
    for (const s of SIDES) room.seats[s]!.offered = null
  }
  private finish(room: Room, result: Result) {
    const { game } = room
    if (!game || game.state.result) return
    game.conclude(result, this.now())
    this.tellEnd(room)
  }
  private checkTime(room: Room): boolean {
    if (!room.game?.checkTime(this.now())) return false
    this.tellEnd(room)
    return true
  }
  private tellEnd(room: Room) {
    room.touched = this.now(); room.draw = null
    const { id, result, clock } = room.game!.state
    for (const s of SIDES) room.seats[s]?.link?.tell('end', { gameId: id, result: result!, clock })
  }
  private close(room: Room, why: Closing) {
    this.rooms.delete(room.code)
    for (const s of SIDES) room.seats[s]?.link?.tell('closed', why)
  }
  private askDraw(room: Room, by: Side | null) {
    room.draw = by
    for (const s of SIDES) room.seats[s]!.link?.tell('draw', this.asking(by, s))
  }
  private asking = (by: Side | null, reader: Side): Asking => (by && (by === reader ? 'yours' : 'theirs'))

  /* How long a player who is away still has. It only counts while the friend is there: when both lines broke together,
     whoever comes back first must not win by a second. */
  private left(room: Room, side: Side): number | null {
    const seat = room.seats[side], friend = room.seats[other(side)], { game } = room
    if (!seat || seat.link || seat.gone || !friend?.link || !game || game.state.result) return null
    return Math.max(seat.since, friend.since, game.state.moves.length ? 0 : room.touched) + (hasBegun(game.state.moves.length) ? PATIENCE.away : PATIENCE.beginning) - this.now()
  }
  private presence(room: Room, side: Side): Presence {
    const seat = room.seats[side]
    return !seat ? 'none' : seat.gone ? 'gone' : seat.link ? 'here' : 'away'
  }
  private tellPresence(room: Room, side: Side) { room.seats[other(side)]?.link?.tell('friend', this.presence(room, side), this.left(room, side)) }
  private view(room: Room, side: Side): RoomView {
    const { code, limit, game } = room, now = this.now(), friend = other(side)
    return {
      code, side, limit, friend: this.presence(room, friend), left: this.left(room, friend), still: now - room.touched,
      draw: this.asking(room.draw, side), rematch: this.asking(room.rematch, side), game: game && recordOf(game.state, now),
    }
  }
}
