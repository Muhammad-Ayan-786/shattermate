import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { Game } from '../src/core/game'
import { CODE_LENGTH, LETTERS, type FromServer, type OnlineMove, type Presence, type Reply, type RoomView, type Seated } from '../src/core/online'
import { recordOf } from '../src/core/record'
import type { Clock, Limit, Side } from '../src/core/types'

/* The rooms and what may happen in them. No network code: a player is a Link that can be told things, and the time comes from outside. */

const MINUTE = 60_000
export const RULES = {
  rooms: 500,
  waiting: 30 * MINUTE,        // for a friend who never comes
  empty: 5 * MINUTE,           // both players are away
  finished: 10 * MINUTE,       // time for a rematch
  still: 120 * MINUTE,         // nobody moves and no clock runs
}

export type Link = { tell: <E extends keyof FromServer>(event: E, ...data: Parameters<FromServer[E]>) => void }
type Seat = { key: string; link: Link | null; awaySince: number }
type Room = { code: string; limit: Limit | null; seats: Record<Side, Seat | null>; game: Game | null; touched: number }
/* Where somebody sits. The connection keeps it, and hands it back with every request. */
export type Place = { room: Room; side: Side }
export type Placed = { ok: true; place: Place } & Seated

const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')
const no = <R extends string>(reason: R) => ({ ok: false as const, reason })
const newCode = () => Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join('')
const newKey = () => randomBytes(16).toString('base64url')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export class Rooms {
  private rooms = new Map<string, Room>()
  constructor(private now: () => number = Date.now) {}
  get size() { return this.rooms.size }

  create(limit: Limit | null, side: Side | 'any', link: Link): Placed | ReturnType<typeof no<'busy'>> {
    if (this.rooms.size >= RULES.rooms) return no('busy')
    const mine = side === 'any' ? (randomInt(2) ? 'w' : 'b') : side
    let code = newCode()
    while (this.rooms.has(code)) code = newCode()
    const room: Room = { code, limit, seats: { w: null, b: null }, game: null, touched: this.now() }
    this.rooms.set(code, room)
    return this.sit(room, mine, link)
  }

  /* What a friend sees before joining. It takes nothing, so a chat app may open the link. */
  look(code: string): Reply<{ limit: Limit | null; side: Side }> {
    const room = this.rooms.get(code)
    if (!room) return no('gone')
    const side = free(room)
    return side ? { ok: true, limit: room.limit, side } : no('full')
  }

  join(code: string, link: Link): Placed | ReturnType<typeof no<'gone' | 'full'>> {
    const room = this.rooms.get(code)
    if (!room) return no('gone')
    const side = free(room)
    if (!side) return no('full')
    const placed = this.sit(room, side, link)
    room.game = new Game(randomBytes(9).toString('base64url'), undefined, room.limit)
    room.game.run(true, this.now())
    room.touched = this.now()
    room.seats[other(side)]!.link?.tell('room', this.view({ room, side: other(side) }))
    return { ...placed, room: this.view(placed.place) }
  }

  /* After a refresh or a lost connection. The newest window has the seat. */
  back(code: string, key: string, link: Link): Placed | ReturnType<typeof no<'gone'>> {
    const room = this.rooms.get(code), side = room && (['w', 'b'] as const).find((s) => room.seats[s] && same(room.seats[s].key, key))
    if (!room || !side) return no('gone')
    const seat = room.seats[side]!, old = seat.link
    seat.link = link
    if (old && old !== link) old.tell('replaced')
    if (!old) this.tellFriend(room, side, 'here')
    return { ok: true, place: { room, side }, key, room: this.view({ room, side }) }
  }

  move(place: Place, link: Link, move: OnlineMove): Reply<{ clock: Clock | null }> {
    const { room, side } = place, { game } = room, now = this.now()
    if (this.rooms.get(room.code) !== room) return no('gone')
    if (room.seats[side]!.link !== link) return no('moved-elsewhere')
    if (!game) return no('no-friend-yet')
    if (move.by !== side) return no('not-your-turn')
    if (this.checkTime(room)) return no('game-over')
    const message = { ...move, sentAt: now }, answer = game.play(message)       // the server's own time, never the player's
    if (!answer.ok) return answer
    room.touched = now
    const { clock } = answer.state
    room.seats[other(side)]!.link?.tell('move', { ...message, ...(clock && { clock }) })
    return { ok: true, clock }
  }

  /* The connection ended. The seat is kept. */
  away({ room, side }: Place, link: Link) {
    const seat = room.seats[side]!
    if (seat.link !== link) return                 // a newer window has it
    seat.link = null; seat.awaySince = this.now()
    this.tellFriend(room, side, 'away')
  }
  /* The player goes on purpose. A room nobody has joined goes with them. */
  leave(place: Place, link: Link) {
    if (place.room.game || place.room.seats[place.side]!.link !== link) this.away(place, link)
    else this.rooms.delete(place.room.code)
  }

  /* Once a second: ends games whose time is up and removes rooms nobody needs. */
  sweep() {
    const now = this.now()
    for (const room of this.rooms.values()) {
      this.checkTime(room)
      const seats = Object.values(room.seats).filter((s) => s !== null), state = room.game?.state, idle = now - room.touched
      const over = !state ? idle >= RULES.waiting
        : seats.every((s) => !s.link && now - s.awaySince >= RULES.empty)
          || (state.result ? idle >= RULES.finished : state.since === null && idle >= RULES.still)
      if (!over) continue
      this.rooms.delete(room.code)
      for (const s of seats) s.link?.tell('closed')
    }
  }
  /* Before the server stops. */
  closeAll() {
    for (const { seats } of this.rooms.values()) for (const s of Object.values(seats)) s?.link?.tell('closed')
    this.rooms.clear()
  }

  private sit(room: Room, side: Side, link: Link): Placed {
    const key = newKey(), place = { room, side }
    room.seats[side] = { key, link, awaySince: 0 }
    return { ok: true, place, key, room: this.view(place) }
  }
  private checkTime(room: Room): boolean {
    const { game } = room
    if (!game?.checkTime(this.now())) return false
    room.touched = this.now()
    const { id, result, clock } = game.state
    for (const s of Object.values(room.seats)) s?.link?.tell('end', { gameId: id, result: result!, clock })
    return true
  }
  private view({ room, side }: Place): RoomView {
    const { code, limit, game } = room, seat = room.seats[other(side)], friend: Presence = !seat ? 'none' : seat.link ? 'here' : 'away'
    return { code, side, limit, friend, game: game && recordOf(game.state, this.now()) }
  }
  private tellFriend(room: Room, side: Side, presence: Presence) { room.seats[other(side)]?.link?.tell('friend', presence) }
}

const free = ({ seats }: Room): Side | null => (seats.w ? (seats.b ? null : 'b') : 'w')
