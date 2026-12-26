import { beforeEach, describe, expect, it } from 'vitest'
import { PATIENCE, type OnlineMove } from '../../src/core/online'
import type { Limit, Side, Square } from '../../src/core/types'
import { Rooms, RULES, type Link, type Placed } from '../../server/rooms'

/* What happens when somebody leaves, stops, gives up, or wants another game. A pretend clock and pretend players. */
const SECOND = 1000, MINUTE = 60 * SECOND, KEY = 'b'.repeat(22)
const no = (reason: string) => ({ ok: false, reason }), yes = { ok: true }
let now = 0, rooms: Rooms
beforeEach(() => { now = 1_000_000; rooms = new Rooms(() => now) })

type Told = [event: string, ...data: any[]]
const player = () => { const told: Told[] = []; return { told, tell: ((...a: Told) => { told.push(a) }) as Link['tell'], heard: (event: string) => told.filter((t) => t[0] === event).map(([, ...data]) => data) } }
const placed = (p: unknown) => { expect(p).toMatchObject({ ok: true }); return p as Placed }
const pass = (ms: number) => { for (const end = now + ms; now < end;) { now = Math.min(end, now + SECOND); rooms.sweep() } }

const OPENING = [['w', 'e2', 'e4'], ['b', 'e7', 'e5'], ['w', 'g1', 'f3'], ['b', 'b8', 'c6']] as const
/* Two players, after this many moves. */
function pair(moves = 0, limit: Limit | null = null) {
  const w = player(), b = player(), white = placed(rooms.create(limit, 'w', w)), { code } = white.room, black = placed(rooms.join(code, KEY, b))
  const send = (by: Side, from: string, to: string) => {
    const at = by === 'w' ? white : black, { game } = at.place.room
    return rooms.move(at.place, by === 'w' ? w : b, { v: 1, gameId: game!.id, ply: game!.state.moves.length, by, from: from as Square, to: to as Square } satisfies OnlineMove)
  }
  for (const [by, from, to] of OPENING.slice(0, moves)) expect(send(by, from, to).ok).toBe(true)
  return { w, b, code, white, black, send, result: () => white.place.room.game!.state.result }
}

describe('The connection is lost', () => {
  it('the friend is told how long there is, and wins when the time is over', () => {
    const { w, b, black, result } = pair(2)
    rooms.away(black.place, b)
    expect(w.heard('friend')).toEqual([['away', 60 * SECOND]])
    pass(59 * SECOND); expect(result()).toBeNull()
    pass(SECOND); expect(result()).toEqual({ kind: 'left', winner: 'w' })
    pass(MINUTE); expect(w.heard('end')).toHaveLength(1)
  })
  it('coming back in time saves the game, and the friend is told', () => {
    const { w, b, code, black, result } = pair(2)
    rooms.away(black.place, b); pass(59 * SECOND)
    placed(rooms.back(code, KEY, player()))
    expect(w.heard('friend')).toEqual([['away', 60 * SECOND], ['here', null]])
    pass(3 * MINUTE); expect(result()).toBeNull()
  })
  it('coming back too late shows the end', () => {
    const { b, code, black } = pair(2)
    rooms.away(black.place, b); pass(61 * SECOND)
    expect(placed(rooms.back(code, KEY, player())).room.game!.ended).toEqual({ kind: 'left', winner: 'w' })
  })
  it('a second loss gets the full time again', () => {
    const { b, code, black, result } = pair(2), again = player()
    rooms.away(black.place, b); pass(50 * SECOND)
    const { place } = placed(rooms.back(code, KEY, again)); rooms.away(place, again)
    pass(59 * SECOND); expect(result()).toBeNull(); pass(SECOND); expect(result()).not.toBeNull()
  })
  it('both lost: nobody wins while both are away, and who comes back first still waits a full minute', () => {
    const { w, b, code, white, black, result } = pair(2)
    rooms.away(white.place, w); now += 10; rooms.away(black.place, b)
    pass(4 * MINUTE); expect(result()).toBeNull()
    expect(placed(rooms.back(code, white.key, player())).room).toMatchObject({ friend: 'away', left: 60 * SECOND })
    pass(59 * SECOND); expect(result()).toBeNull(); pass(SECOND); expect(result()).toEqual({ kind: 'left', winner: 'w' })
  })
  it('who refreshes while waiting sees the time that is left', () => {
    const { w, b, code, white, black } = pair(2)
    rooms.away(black.place, b); pass(20 * SECOND)
    expect(placed(rooms.back(code, white.key, w)).room).toMatchObject({ friend: 'away', left: 40 * SECOND })
  })
  it('before both have moved it is called off after three minutes, and nobody loses', () => {
    for (const moves of [0, 1]) {
      const { w, b, code, black, result } = pair(moves)
      rooms.away(black.place, b); expect(w.heard('friend')).toEqual([['away', PATIENCE.beginning]])
      pass(3 * MINUTE - SECOND); expect(w.heard('closed')).toEqual([])
      pass(SECOND); expect(w.heard('closed')).toEqual([['called-off']])
      expect(result()).toBeNull(); expect(rooms.look(code)).toEqual(no('gone'))
    }
  })
  it('the friend who waited for the invitation has three minutes from the moment one joins', () => {
    const w = player(), b = player(), { place, room: { code } } = placed(rooms.create(null, 'w', w))
    rooms.away(place, w); pass(20 * MINUTE)                      // White is in another app, sending the link
    expect(placed(rooms.join(code, KEY, b)).room).toMatchObject({ friend: 'away', left: 3 * MINUTE })
    pass(3 * MINUTE - SECOND); expect(b.heard('closed')).toEqual([]); pass(SECOND); expect(b.heard('closed')).toEqual([['called-off']])
  })
  it('a running clock may end it earlier', () => {
    const { w, b, black, send } = pair(2, { minutes: 1, add: 0 })
    pass(20 * SECOND); send('w', 'g1', 'f3'); pass(30 * SECOND)
    rooms.away(black.place, b); pass(29 * SECOND); expect(w.heard('end')).toEqual([])
    pass(2 * SECOND); expect(w.heard('end')).toMatchObject([[{ result: { kind: 'time', winner: 'w' } }]])
  })
  it('a finished game stays as it ended', () => {
    const { w, b, white, black, result } = pair(2)
    rooms.resign(white.place, w); rooms.away(black.place, b)
    expect(w.heard('friend')).toEqual([['away', null]])
    pass(2 * MINUTE); expect(result()).toEqual({ kind: 'resigned', winner: 'b' })
  })
})

describe('Leaving on purpose', () => {
  it('ends a game at once, without any wait', () => {
    const { w, b, code, black, result } = pair(2)
    rooms.leave(black.place, b)
    expect(result()).toEqual({ kind: 'left', winner: 'w' })
    expect(w.told.slice(-2)).toMatchObject([['end', { result: { kind: 'left', winner: 'w' } }], ['friend', 'gone', null]])
    expect(rooms.back(code, KEY, player())).toEqual(no('gone'))          // for good
    expect(rooms.join(code, KEY, player())).toEqual(no('full'))
  })
  it('calls it off when the game has not begun', () => {
    for (const moves of [0, 1]) { const { w, b, black } = pair(moves); rooms.leave(black.place, b); expect(w.heard('closed')).toEqual([['called-off']]); expect(w.heard('end')).toEqual([]) }
    expect(rooms.size).toBe(0)
  })
  it('after the end it changes nothing, and the room goes when both have left', () => {
    const { w, b, white, black, result } = pair(2)
    rooms.resign(black.place, b); rooms.leave(black.place, b)
    expect(result()).toEqual({ kind: 'resigned', winner: 'w' }); expect(w.heard('friend')).toEqual([['gone', null]])
    expect(rooms.rematch(white.place, w)).toEqual(no('not-now'))
    rooms.leave(white.place, w); expect(rooms.size).toBe(0)
  })
  it('somebody whose time is over loses by the clock, not by leaving', () => {
    const { b, black, result } = pair(3, { minutes: 1, add: 0 })
    now += MINUTE; rooms.leave(black.place, b); expect(result()).toEqual({ kind: 'time', winner: 'w' })
  })
})

describe('A friend who does not move', () => {
  it('may be left after five minutes without a clock', () => {
    const { w, white, result } = pair(3)
    pass(5 * MINUTE - SECOND); expect(rooms.stopWaiting(white.place, w)).toEqual(no('not-now'))
    pass(SECOND); expect(rooms.stopWaiting(white.place, w)).toEqual(yes); expect(result()).toEqual({ kind: 'left', winner: 'w' })
  })
  it('never by the one whose turn it is, and never while a clock runs', () => {
    const slow = pair(3), timed = pair(3, { minutes: 60, add: 0 })
    pass(10 * MINUTE)
    expect(rooms.stopWaiting(slow.black.place, slow.b)).toEqual(no('not-now'))
    expect(rooms.stopWaiting(timed.white.place, timed.w)).toEqual(no('not-now'))
  })
  it('before the game has begun it is called off', () => {
    const { w, b, black } = pair(0, { minutes: 5, add: 0 })
    pass(5 * MINUTE); expect(rooms.stopWaiting(black.place, b)).toEqual(yes)
    for (const p of [w, b]) expect(p.heard('closed')).toEqual([['idle']])
  })
})

describe('Resigning and draws', () => {
  it('resigning gives the friend the win, also when it is not one\'s turn', () => {
    const { w, b, white, black, result } = pair(3)
    expect(rooms.resign(white.place, w)).toEqual(yes); expect(result()).toEqual({ kind: 'resigned', winner: 'b' })
    for (const p of [w, b]) expect(p.heard('end')).toHaveLength(1)
    expect(rooms.resign(black.place, b)).toEqual(no('game-over'))
  })
  it('there is nothing to resign or to draw before both have moved', () => {
    const { w, white } = pair(1)
    for (const ask of ['resign', 'draw'] as const) expect(rooms[ask](white.place, w)).toEqual(no('not-now'))
  })
  it('a draw needs both', () => {
    const { w, b, white, black, result } = pair(2)
    expect(rooms.draw(white.place, w)).toEqual(yes); expect(result()).toBeNull()
    expect([w.heard('draw'), b.heard('draw')]).toEqual([[['yours']], [['theirs']]])
    expect(rooms.draw(white.place, w)).toEqual(no('not-now')); expect(result()).toBeNull()       // nobody agrees with themselves
    expect(rooms.draw(black.place, b)).toEqual(yes); expect(result()).toEqual({ kind: 'draw', reason: 'agreed' })
  })
  it('a refused offer cannot be repeated until one has moved again', () => {
    const { w, b, white, black, send } = pair(2)
    rooms.draw(white.place, w); expect(rooms.decline(white.place, w)).toEqual(no('not-now')); expect(rooms.decline(black.place, b)).toEqual(yes)
    expect(w.heard('draw').at(-1)).toEqual(['declined'])
    expect(rooms.draw(white.place, w)).toEqual(no('not-now'))
    send('w', 'g1', 'f3'); expect(rooms.draw(white.place, w)).toEqual(yes)
  })
  it('playing on is a no, and one\'s own move keeps the offer', () => {
    const { w, b, white, black, send } = pair(2)
    rooms.draw(white.place, w); send('w', 'g1', 'f3'); expect(white.place.room.draw).toBe('w')
    send('b', 'b8', 'c6'); expect(white.place.room.draw).toBeNull(); expect(w.heard('draw').at(-1)).toEqual([null])
    expect(rooms.decline(black.place, b)).toEqual(no('not-now'))
  })
  it('an offer is still there after a refresh', () => {
    const { w, code, white } = pair(2)
    rooms.draw(white.place, w); expect(placed(rooms.back(code, KEY, player())).room.draw).toBe('theirs')
  })
})

describe('Another game', () => {
  const over = () => { const p = pair(2, { minutes: 5, add: 0 }); rooms.resign(p.black.place, p.b); return p }
  it('needs both, changes the colours and starts afresh', () => {
    const { w, b, code, white, black, send } = over(), first = white.place.room.game!.id
    expect(rooms.rematch(white.place, w)).toEqual(yes); expect([w.heard('rematch'), b.heard('rematch')]).toEqual([[['yours']], [['theirs']]])
    rooms.rematch(white.place, w); expect(white.place.room.game!.id).toBe(first)                        // asking twice is not agreeing
    expect(rooms.rematch(black.place, b)).toEqual(yes)
    expect(w.heard('room').at(-1)![0]).toMatchObject({ side: 'b', friend: 'here', rematch: null, draw: null, game: { moves: [], ended: null, clock: { w: 300_000, b: 300_000 } } })
    expect(b.heard('room').at(-1)![0]).toMatchObject({ side: 'w' })
    expect([white.place.side, black.place.side]).toEqual(['b', 'w'])
    const { game } = white.place.room
    expect(game!.id).not.toBe(first)
    expect(send('w', 'e2', 'e4')).toEqual(no('not-your-turn'))                                          // the old White has Black now
    expect(rooms.move(black.place, b, { v: 1, gameId: game!.id, ply: 0, by: 'w', from: 'e2', to: 'e4' }).ok).toBe(true)
    expect(placed(rooms.back(code, white.key, player())).room.side).toBe('b')                          // and the keys go with them
    expect(placed(rooms.back(code, KEY, player())).room.side).toBe('w')
  })
  it('leaving and losing the line work for the changed seats too', () => {
    const { w, b, white, black } = over()
    rooms.rematch(white.place, w); rooms.rematch(black.place, b); rooms.away(white.place, w)
    expect(b.heard('friend')).toEqual([['away', PATIENCE.beginning]])
  })
  it('cannot be asked for in the middle of a game', () => { const { w, white } = pair(2); expect(rooms.rematch(white.place, w)).toEqual(no('not-now')) })
  it('may be asked for until ten minutes after the end', () => {
    const { w, white } = over()
    pass(RULES.finished - SECOND); expect(rooms.rematch(white.place, w)).toEqual(yes)
    pass(RULES.finished - SECOND); expect(w.heard('closed')).toEqual([]); pass(SECOND); expect(w.heard('closed')).toEqual([['idle']])
  })
})

describe('Small things', () => {
  it('a reaction reaches the friend only, and not too often', () => {
    const { w, b, white, black } = pair()
    expect(rooms.react(white.place, w, 'Good luck')).toEqual(yes); expect([w.heard('reaction'), b.heard('reaction')]).toEqual([[], [['Good luck']]])
    expect(rooms.react(white.place, w, 'Oops')).toEqual(no('too-many')); expect(rooms.react(black.place, b, 'Thank you')).toEqual(yes)
    now += PATIENCE.reaction; expect(rooms.react(white.place, w, 'Oops')).toEqual(yes)
  })
  it('joining again with the same key gives the same seat, in case the answer was lost', () => {
    const w = player(), { room: { code } } = placed(rooms.create(null, 'w', w)), first = player()
    const one = placed(rooms.join(code, KEY, first)), two = placed(rooms.join(code, KEY, first))
    expect([two.key, two.room.side, two.room.game!.id]).toEqual([one.key, one.room.side, one.room.game!.id])
    expect(first.heard('replaced')).toEqual([]); expect(w.heard('room')).toHaveLength(1)
  })
  it('a window that was replaced can do nothing any more', () => {
    const { w, code, white } = pair(2), newer = player(); rooms.back(code, white.key, newer)
    for (const ask of ['resign', 'draw', 'decline', 'stopWaiting'] as const) expect(rooms[ask](white.place, w), ask).toEqual(no('moved-elsewhere'))
    expect(rooms.react(white.place, w, 'Oops')).toEqual(no('gone')); rooms.leave(white.place, w)
    expect(white.place.room.game!.state.result).toBeNull()
  })
  it('a room that is gone sends nothing any more', () => {
    const { w, b, white, black } = pair(); rooms.leave(black.place, b); const { length } = b.told
    rooms.away(white.place, w); expect(b.told).toHaveLength(length)
  })
})
