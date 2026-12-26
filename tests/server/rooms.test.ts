import { beforeEach, describe, expect, it } from 'vitest'
import { LETTERS, PATIENCE, readCode, showCode, type OnlineMove } from '../../src/core/online'
import { gameFrom } from '../../src/core/record'
import type { Side, Square } from '../../src/core/types'
import { Rooms, RULES, type Link, type Placed } from '../../server/rooms'

/* The rooms on their own, with a pretend clock and pretend players. */
const MINUTE = 60_000, KEY = 'b'.repeat(22), THIRD = 'c'.repeat(22)
let now = 0, rooms: Rooms
beforeEach(() => { now = 1_000_000; rooms = new Rooms(() => now) })

type Told = [event: string, ...data: any[]]
const player = () => { const told: Told[] = []; return { told, tell: ((...a: Told) => { told.push(a) }) as Link['tell'], heard: (event: string) => told.filter((t) => t[0] === event) } }
type Player = ReturnType<typeof player>
const placed = (p: unknown) => { expect(p).toMatchObject({ ok: true }); return p as Placed }

function pair(limit: { minutes: number; add: number } | null = null) {
  const w = player(), b = player(), white = placed(rooms.create(limit, 'w', w)), code = white.room.code, black = placed(rooms.join(code, KEY, b))
  const seat = { w: { who: w, ...white }, b: { who: b, ...black } }
  let ply = 0
  const send = (by: Side, from: string, to: string, more: Partial<OnlineMove> = {}) => {
    const answer = rooms.move(seat[by].place, seat[by].who, { v: 1, gameId: black.room.game!.id, ply, by, from: from as Square, to: to as Square, ...more })
    if (answer.ok) ply++
    return answer
  }
  return { w, b, code, white, black, send }
}

describe('Room codes', () => {
  it('are 12 letters that cannot be mistaken, and never the same', () => {
    const codes = Array.from({ length: 400 }, () => placed(rooms.create(null, 'w', player())).room.code)
    expect(new Set(codes).size).toBe(400)
    for (const c of codes) expect(c).toMatch(new RegExp(`^[${LETTERS}]{12}$`))
    expect(LETTERS).toHaveLength(32)
    expect(new Set(codes.join('')).size).toBe(32)          // every letter is used
  })
  it('can be typed carelessly', () => {
    const { code } = placed(rooms.create(null, 'w', player())).room
    expect(readCode(` ${showCode(code).toLowerCase()} `)).toBe(code)
    for (const wrong of ['', 'ABCD', `${code}A`, code.slice(1) + '0', code.slice(1) + 'É']) expect(readCode(wrong)).toBeNull()
  })
})

describe('Seats', () => {
  it('looking at a room does not take the seat', () => {
    const { code } = placed(rooms.create({ minutes: 5, add: 3 }, 'w', player())).room
    for (let i = 0; i < 3; i++) expect(rooms.look(code)).toEqual({ ok: true, limit: { minutes: 5, add: 3 }, side: 'b' })
  })
  it('the friend gets the other colour, and both see the game begin', () => {
    for (const side of ['w', 'b'] as const) {
      const host = player(), code = placed(rooms.create(null, side, host)).room.code, guest = placed(rooms.join(code, KEY, player())).room
      expect(guest).toMatchObject({ side: side === 'w' ? 'b' : 'w', friend: 'here', game: { moves: [] } })
      expect(host.heard('room')).toEqual([['room', { ...guest, side }]])
    }
  })
  it('"Either" gives both colours in the end', () => {
    expect(new Set(Array.from({ length: 60 }, () => placed(rooms.create(null, 'any', player())).room.side)).size).toBe(2)
  })
  it('refuses a third visitor and a wrong code', () => {
    const { code } = pair()
    expect(rooms.join(code, THIRD, player())).toEqual({ ok: false, reason: 'full' })
    expect(rooms.look(code)).toEqual({ ok: false, reason: 'full' })
    expect(rooms.join('AAAAAAAAAAAA', THIRD, player())).toEqual({ ok: false, reason: 'gone' })
  })
  it('the code alone never gives back a seat, and the two keys differ', () => {
    const { code, white, black } = pair()
    expect(white.key).toMatch(/^[\w-]{22}$/)
    expect(white.key).not.toBe(black.key)
    for (const key of ['', code, white.key.slice(1), `${white.key.slice(0, 21)}!`]) expect(rooms.back(code, key, player())).toEqual({ ok: false, reason: 'gone' })
  })
  it('never tells a player the other one\'s key', () => {
    const { w, b, white, black, send } = pair({ minutes: 5, add: 0 })
    send('w', 'e2', 'e4'); send('b', 'e7', 'e5')
    expect(JSON.stringify([w.told, white.room])).not.toContain(black.key)
    expect(JSON.stringify([b.told, black.room])).not.toContain(white.key)
  })
  it('stops at the most rooms it may hold', () => {
    for (let i = 0; i < RULES.rooms; i++) rooms.create(null, 'w', player())
    expect(rooms.create(null, 'w', player())).toEqual({ ok: false, reason: 'busy' })
  })
})

describe('Moves', () => {
  it('a good move goes to the friend, and only to the friend', () => {
    const { w, b, send } = pair()
    expect(send('w', 'e2', 'e4')).toEqual({ ok: true, clock: null })
    expect(b.heard('move')).toMatchObject([['move', { ply: 0, by: 'w', from: 'e2', to: 'e4' }]])
    expect(w.heard('move')).toEqual([])
  })
  it('refuses everything that is not a legal move by the right player at the right moment', () => {
    const { b, send, white, w } = pair()
    expect(send('b', 'e7', 'e5')).toMatchObject({ reason: 'not-your-turn' })                       // Black first
    expect(send('b', 'e2', 'e4', { by: 'w' })).toMatchObject({ reason: 'not-your-turn' })          // Black pretends to be White
    expect(send('w', 'e2', 'e5')).toMatchObject({ reason: 'illegal' })
    expect(send('w', 'e2', 'e4', { ply: 1 })).toMatchObject({ reason: 'out-of-order' })
    expect(send('w', 'e2', 'e4', { gameId: 'another' })).toMatchObject({ reason: 'wrong-game' })
    expect(send('w', 'e2', 'e4', { promotion: 'q' })).toMatchObject({ reason: 'illegal' })
    expect(send('w', 'e2', 'e4').ok).toBe(true)
    expect(send('w', 'd2', 'd4')).toMatchObject({ reason: 'not-your-turn' })                       // twice in a row
    expect(rooms.move(white.place, w, { v: 1, gameId: white.place.room.game!.id, ply: 0, by: 'w', from: 'e2', to: 'e4' })).toMatchObject({ reason: 'out-of-order' })   // the same again
    expect(b.heard('move')).toHaveLength(1)
  })
  it('refuses moves before the friend is there', () => {
    const w = player(), { place } = placed(rooms.create(null, 'w', w))
    expect(rooms.move(place, w, { v: 1, gameId: 'x', ply: 0, by: 'w', from: 'e2', to: 'e4' })).toEqual({ ok: false, reason: 'no-friend-yet' })
  })
  it('ends with checkmate, and nothing can be played after it', () => {
    const { send, black } = pair()
    for (const [by, from, to] of [['w', 'f2', 'f3'], ['b', 'e7', 'e5'], ['w', 'g2', 'g4'], ['b', 'd8', 'h4']] as const) expect(send(by, from, to).ok).toBe(true)
    expect(black.place.room.game!.state.result).toEqual({ kind: 'checkmate', winner: 'b' })
    expect(send('w', 'a2', 'a3')).toMatchObject({ reason: 'game-over' })
  })
})

describe('Clocks', () => {
  it('are the server\'s: they begin with the first move and add seconds', () => {
    const { b, send } = pair({ minutes: 5, add: 3 })
    now += 40_000                                                    // White thinks about the first move for free
    expect(send('w', 'e2', 'e4')).toEqual({ ok: true, clock: { w: 303_000, b: 300_000 } })
    now += 10_000
    expect(send('b', 'e7', 'e5')).toEqual({ ok: true, clock: { w: 303_000, b: 293_000 } })
    expect(b.heard('move')[0][1].clock).toEqual({ w: 303_000, b: 300_000 })
  })
  it('a move that comes too late loses, and both are told once', () => {
    const { w, b, send } = pair({ minutes: 1, add: 0 })
    send('w', 'e2', 'e4'); now += MINUTE
    expect(send('b', 'e7', 'e5')).toMatchObject({ reason: 'game-over' })
    rooms.sweep()
    for (const p of [w, b]) expect(p.heard('end')).toMatchObject([['end', { result: { kind: 'time', winner: 'w' }, clock: { w: 60_000, b: 0 } }]])
  })
  it('time runs out without any move, also for somebody who is away', () => {
    const { w, b, black, send } = pair({ minutes: 1, add: 0 })
    send('w', 'e2', 'e4'); rooms.away(black.place, b)
    now += MINUTE - 1; rooms.sweep(); expect(w.heard('end')).toEqual([])
    now += 1; rooms.sweep(); expect(w.heard('end')).toHaveLength(1)
  })
})

describe('Going and coming back', () => {
  it('gives back the same position, clocks and seat', () => {
    const { w, b, code, black, send } = pair({ minutes: 5, add: 0 })
    send('w', 'e2', 'e4'); now += 7000
    rooms.away(black.place, b); expect(w.heard('friend')).toEqual([['friend', 'away', PATIENCE.beginning]])
    now += 5000
    const again = placed(rooms.back(code, black.key, player()))
    expect(again.room).toMatchObject({ side: 'b', friend: 'here', game: { moves: [{ from: 'e2', to: 'e4' }], clock: { w: 300_000, b: 288_000 } } })
    expect(gameFrom(again.room.game)!.state.fen).toBe(black.place.room.game!.state.fen)
    expect(w.heard('friend')).toEqual([['friend', 'away', PATIENCE.beginning], ['friend', 'here', null]])
  })
  it('the newest window plays and the older one is told', () => {
    const { w, b, code, black, white, send } = pair(), newer: Player = player()
    send('w', 'e2', 'e4')
    const again = placed(rooms.back(code, black.key, newer)), move: OnlineMove = { v: 1, gameId: again.room.game!.id, ply: 1, by: 'b', from: 'e7', to: 'e5' }
    expect(b.heard('replaced')).toHaveLength(1)
    expect(rooms.move(black.place, b, move)).toEqual({ ok: false, reason: 'moved-elsewhere' })
    rooms.away(black.place, b); rooms.leave(black.place, b)            // the old window closes: nobody has left
    expect(w.heard('friend')).toEqual([])
    expect(rooms.move(again.place, newer, move).ok).toBe(true)
    expect(rooms.move(white.place, w, { ...move, ply: 2, by: 'w', from: 'g1', to: 'f3' }).ok).toBe(true)
  })
  it('the one who waits may refresh, and the friend can join meanwhile', () => {
    const w = player(), { place, key, room: { code } } = placed(rooms.create(null, 'w', w))
    rooms.away(place, w)
    expect(placed(rooms.join(code, KEY, player())).room.friend).toBe('away')
    expect(placed(rooms.back(code, key, player())).room).toMatchObject({ friend: 'here', game: { moves: [] } })
  })
})

describe('Rooms nobody needs', () => {
  const gone = (code: string) => { rooms.sweep(); return !rooms.look(code).ok && (rooms.look(code) as { reason: string }).reason === 'gone' }
  it('goes when nobody joins for 30 minutes', () => {
    const w = player(), { code } = placed(rooms.create(null, 'w', w)).room
    now += 30 * MINUTE - 1; expect(gone(code)).toBe(false)
    now += 1; expect(gone(code)).toBe(true); expect(w.heard('closed')).toHaveLength(1); expect(rooms.size).toBe(0)
  })
  it('goes when both are away for 5 minutes, and then nobody has won', () => {
    const { code, white, black, w, b, send } = pair()
    send('w', 'e2', 'e4'); send('b', 'e7', 'e5')
    rooms.away(white.place, w); rooms.away(black.place, b); now += 5 * MINUTE - 1; expect(gone(code)).toBe(false)
    expect(white.place.room.game!.state.result).toBeNull()
    now += 1; expect(gone(code)).toBe(true)
  })
  it('goes 10 minutes after the end', () => {
    const { code, send } = pair({ minutes: 1, add: 0 })
    send('w', 'e2', 'e4'); now += MINUTE; expect(gone(code)).toBe(false)
    now += 10 * MINUTE - 1; expect(gone(code)).toBe(false)
    now += 1; expect(gone(code)).toBe(true)
  })
  it('goes when an untimed game stands still for 2 hours, but a long think on the clock is safe', () => {
    const slow = pair({ minutes: 180, add: 0 }), untimed = pair()
    slow.send('w', 'e2', 'e4'); untimed.send('w', 'e2', 'e4')
    now += 120 * MINUTE - 1; expect(gone(untimed.code)).toBe(false)
    now += 1; expect(gone(untimed.code)).toBe(true); expect(gone(slow.code)).toBe(false)
    expect(untimed.send('b', 'e7', 'e5')).toEqual({ ok: false, reason: 'gone' })
  })
  it('goes at once when the one who waits leaves on purpose', () => {
    const w = player(), { place, room: { code } } = placed(rooms.create(null, 'w', w))
    rooms.leave(place, w); expect(gone(code)).toBe(true)
  })
})
