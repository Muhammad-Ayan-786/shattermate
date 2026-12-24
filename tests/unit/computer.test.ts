import { describe, expect, it } from 'vitest'
import { timeLeft } from '@/core/clock'
import { Game } from '@/core/game'
import { gameFrom, recordOf } from '@/core/record'
import type { Seats, Square } from '@/core/types'
import { describe as say, describeEnd, nameOf } from '@/core/words'
import { pickMove, readLine, type Line } from '@/engine/levels'

const me: Seats = { w: 'human', b: 'medium' }
const go = (g: Game, line: string, at = 0) => line.split(' ').forEach((m) => {
  if (!g.play({ v: 1, gameId: g.id, ply: g.state.moves.length, by: g.state.turn, from: m.slice(0, 2) as Square, to: m.slice(2, 4) as Square, sentAt: at }).ok) throw new Error(m)
})

describe('taking back', () => {
  it('returns to the player, whoever is to move', () => {
    const g = new Game('t', undefined, null, me)
    expect(g.takeBack('w', 0)).toBe(false)
    go(g, 'e2e4 e7e5 g1f3')
    expect(g.takeBack('w', 0)).toBe(true); expect(g.state.moves).toHaveLength(2)      // the computer had not answered yet
    expect(g.takeBack('w', 0)).toBe(true); expect(g.state.fen).toBe(new Game('x').state.fen)
    go(g, 'd2d4'); expect(g.state.moves.map((m) => m.san)).toEqual(['d4'])
  })
  it('leaves nothing to undo for Black before its first move', () => {
    const g = new Game('t', undefined, null, { w: 'easy', b: 'human' })
    go(g, 'e2e4'); expect(g.takeBack('b', 0)).toBe(false); expect(g.state.moves).toHaveLength(1)
  })
  it('forgets repeated positions that were undone, and keeps the time spent', () => {
    const g = new Game('t', undefined, { minutes: 5, add: 0 }, me)
    g.run(true, 0)
    go(g, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1')
    g.takeBack('w', 10_000); expect(timeLeft(g.state, 'b', 10_000)).toBe(290_000)
    go(g, 'e2e4 f6g8', 10_000); expect(g.state.result).toBeNull()
  })
})

describe('the opponent', () => {
  it('is remembered in a save, and an impossible one is refused', () => {
    const g = new Game('t', undefined, null, me), r = JSON.parse(JSON.stringify(recordOf(g.state, 0)))
    expect(gameFrom(r)!.state.seats).toEqual(me)
    expect(gameFrom({ ...r, seats: undefined })!.state.seats).toEqual({ w: 'human', b: 'human' })
    expect(gameFrom({ ...r, seats: { w: 'easy', b: 'hard' } })).toBeNull(); expect(gameFrom({ ...r, seats: { w: 'human', b: 'x' } })).toBeNull()
  })
  it('is named plainly', () => {
    const g = new Game('t', undefined, null, me)
    expect([nameOf(g.state, 'w'), nameOf(g.state, 'b')]).toEqual(['You', 'Computer'])
    go(g, 'e2e4 e7e5'); g.resign('w', 0)
    expect(describeEnd(g.state)).toEqual(['Computer wins', 'You resigned after 1 move']); expect(say(g.state)).toBe('You resign. The computer wins')
    const h = new Game('t', undefined, null, me); go(h, 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7')
    expect(describeEnd(h.state)).toEqual(['Checkmate', 'You win in 4 moves'])
  })
})

describe('choosing a move', () => {
  const lines: Line[] = [{ move: 'best', score: 50 }, { move: 'fair', score: -20 }, { move: 'poor', score: -400 }, { move: 'awful', score: -9000 }]
  const tally = (level: 'easy' | 'medium' | 'hard') => {
    let seed = 7
    const n: Record<string, number> = {}, rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 4000; i++) { const m = pickMove(level, lines, 'best', rnd); n[m] = (n[m] ?? 0) + 1 }
    return n
  }
  it('is careless on Easy, less so on Medium, and never on Hard', () => {
    const [easy, medium, hard] = [tally('easy'), tally('medium'), tally('hard')]
    expect(hard).toEqual({ best: 4000 })
    expect(easy.poor).toBeGreaterThan(medium.poor * 2); expect(medium.poor).toBeGreaterThan(0)
    expect(easy.awful).toBeUndefined(); expect(easy.best).toBeGreaterThan(easy.fair)
  })
  it('reads what the engine says', () => {
    const seen = new Map<number, Line>()
    readLine('info depth 3 seldepth 4 multipv 1 score cp 15 nodes 1180 nps 65555 hashfull 0 time 18 pv e2e4 e7e5 g1f3', seen)
    readLine('info depth 3 seldepth 4 multipv 2 score mate -2 nodes 1180 nps 1 hashfull 0 time 18 pv g2g4', seen)
    readLine('info depth 4 seldepth 4 multipv 1 score cp 90 lowerbound nodes 1180 nps 1 hashfull 0 time 18 pv a2a3', seen)
    readLine('bestmove e2e4 ponder e7e5', seen)
    expect([...seen.values()]).toEqual([{ move: 'e2e4', score: 15 }, { move: 'g2g4', score: -9998 }])
  })
})
