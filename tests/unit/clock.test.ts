import { describe, expect, it } from 'vitest'
import { describeLimit, showTime, timeLeft } from '@/core/clock'
import { Game } from '@/core/game'
import { gameFrom, recordOf } from '@/core/record'
import type { Limit, Promotion, Square } from '@/core/types'
import { describe as say, describeEnd } from '@/core/words'

const blitz: Limit = { minutes: 5, add: 0 }
const go = (g: Game, m: string, at = 0) =>
  g.play({ v: 1, gameId: g.id, ply: g.state.moves.length, by: g.state.turn, from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square, sentAt: at, ...(m[4] && { promotion: m[4] as Promotion }) })
const timed = (limit = blitz, fen?: string) => { const g = new Game('t', fen, limit); g.run(true, 0); return g }

describe('clocks', () => {
  it('start with the first move, and only the side to move loses time', () => {
    const g = timed()
    expect(timeLeft(g.state, 'w', 60_000)).toBe(300_000)
    go(g, 'e2e4', 60_000)
    expect([timeLeft(g.state, 'w', 70_000), timeLeft(g.state, 'b', 70_000)]).toEqual([300_000, 290_000])
    go(g, 'e7e5', 75_000)
    expect([timeLeft(g.state, 'w', 76_000), timeLeft(g.state, 'b', 99_000)]).toEqual([299_000, 285_000])
  })
  it('add seconds after a move', () => {
    const g = timed({ minutes: 1, add: 5 })
    go(g, 'e2e4', 0); go(g, 'e7e5', 10_000)
    expect(g.state.clock).toEqual({ w: 65_000, b: 55_000 })
  })
  it('stand still while held, without touching the moves', () => {
    const g = timed()
    go(g, 'e2e4', 0)
    const { moves } = g.state
    g.run(false, 10_000)
    expect(g.state.since).toBeNull(); expect(timeLeft(g.state, 'b', 999_000)).toBe(290_000)
    g.run(true, 500_000)
    expect(timeLeft(g.state, 'b', 501_000)).toBe(289_000); expect(g.state.moves).toBe(moves)
  })
  it('end the game, and refuse a move that comes too late', () => {
    const g = timed()
    go(g, 'e2e4', 0)
    expect(g.checkTime(299_999)).toBe(false)
    expect(go(g, 'e7e5', 300_000)).toEqual({ ok: false, reason: 'game-over' })
    expect(g.state).toMatchObject({ result: { kind: 'time', winner: 'w' }, clock: { b: 0 }, since: null })
    expect(say(g.state)).toBe('Black ran out of time. White wins')
  })
  it.each([
    ['a bare king', '4k3/8/8/8/8/8/P7/4K3 w - - 0 1', 'a2a3', 'e8e7', 'draw'],
    ['a knight against a queen', '4k1n1/8/8/8/8/8/8/Q3K3 w - - 0 1', 'a1a2', 'e8e7', 'draw'],
    ['a knight against a pawn', '4k1n1/8/8/8/8/8/P7/4K3 w - - 0 1', 'a2a3', 'e8e7', 'time'],
    ['a bishop against a queen', '4k1b1/8/8/8/8/8/8/Q3K3 w - - 0 1', 'a1a3', 'e8f7', 'draw'],
    ['a pawn', '4k3/p7/8/8/8/8/8/Q3K3 w - - 0 1', 'a1b1', 'e8e7', 'time'],
  ])('time out against %s', (_, fen, one, two, kind) => {
    const g = timed(blitz, fen)
    expect(go(g, one, 0).ok && go(g, two, 0).ok).toBe(true)
    g.checkTime(300_000)
    expect(g.state.result?.kind).toBe(kind)
  })
  it('are shown plainly', () => {
    expect([3_900_000, 600_000, 59_001, 20_000, 19_950, 9_400, 0].map(showTime)).toEqual(['1:05:00', '10:00', '1:00', '0:20', '0:20', '0:09.4', '0:00.0'])
    expect([null, { minutes: 1, add: 0 }, { minutes: 15, add: 10 }].map(describeLimit)).toEqual(['No time limit', '1 minute each', '15 minutes each, plus 10 seconds a move'])
  })
})

describe('resigning', () => {
  it('gives the game to the other side, once', () => {
    const g = new Game('t')
    go(g, 'e2e4'); g.resign('b', 0); g.resign('w', 0)
    expect(g.state.result).toEqual({ kind: 'resigned', winner: 'w' }); expect(describeEnd(g.state)).toEqual(['White wins', 'Black resigned after 1 move'])
    expect(go(g, 'e7e5')).toEqual({ ok: false, reason: 'game-over' })
  })
})

describe('saved games', () => {
  const trip = (g: Game, now: number) => gameFrom(JSON.parse(JSON.stringify(recordOf(g.state, now))))!
  it('come back the same, clocks included', () => {
    const g = timed({ minutes: 5, add: 3 })
    ;['e2e4', 'd7d5', 'e4d5', 'g8f6'].forEach((m, i) => go(g, m, i * 1000))
    const back = trip(g, 13_000).state
    expect(back.moves).toEqual(g.state.moves); expect(back.fen).toBe(g.state.fen)
    expect(back.clock).toEqual({ w: timeLeft(g.state, 'w', 13_000), b: timeLeft(g.state, 'b', 13_000) }); expect(back.since).toBeNull()
  })
  it('remember repeated positions, promotions, other starts and endings', () => {
    const g = new Game('t', '7k/P7/8/8/8/8/8/K7 w - - 0 1')
    ;['a7a8q', 'h8g7', 'a8a7', 'g7h8', 'a7a8', 'h8g7'].forEach((m) => go(g, m))
    const back = trip(g, 0)
    for (const h of [g, back]) ['a8a7', 'g7h8', 'a7a8'].forEach((m) => go(h, m))
    expect(g.state.result).toEqual({ kind: 'draw', reason: 'threefold' }); expect(back.state.result).toEqual(g.state.result)
    const quit = new Game('q'); go(quit, 'e2e4'); quit.resign('b', 0)
    expect(trip(quit, 0).state.result).toEqual({ kind: 'resigned', winner: 'w' })
  })
  it('are dropped when damaged', () => {
    const good = recordOf(new Game('t', undefined, blitz).state, 0)
    for (const bad of [null, 7, {}, { ...good, v: 2 }, { ...good, clock: null }, { ...good, startFen: 'nonsense' }, { ...good, moves: [{ from: 'e2', to: 'e5' }] }, { ...good, limit: { minutes: 'x', add: 0 } }, { ...good, ended: { kind: 'time', winner: 'x' } }]) expect(gameFrom(bad)).toBeNull()
    expect(gameFrom(good)).not.toBeNull()
  })
})
