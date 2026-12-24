import { describe, expect, it } from 'vitest'
import puzzles from '@/data/puzzles.json'
import { Game } from '@/core/game'
import { dayOf, judge, partsOf, puzzleGame, puzzleOf, type Puzzle } from '@/core/puzzle'
import { recordOf } from '@/core/record'
import { chanceOf, describeScore, markOfEnd, sanOf, showScore, statesOf, verdictOn } from '@/core/replay'
import { describeGame } from '@/core/words'

const play = (game: Game, moves: string) => {
  for (const m of moves.split(' ')) game.play({ v: 1, gameId: game.state.id, ply: game.state.moves.length, by: game.state.turn, ...partsOf(m), sentAt: 0 })
  return game
}
const FOOLS = 'f2f3 e7e5 g2g4 d8h4'

describe('replay', () => {
  it('gives every position from the start to the end', () => {
    const { state } = play(new Game('a'), FOOLS), states = statesOf(recordOf(state, 0))!
    expect(states.map((s) => s.moves.length)).toEqual([0, 1, 2, 3, 4])
    expect(states[4].fen).toBe(state.fen)
    expect(states[4].result).toEqual(state.result)
    expect(states[3].result).toBeNull()
  })
  it('keeps how a game ended when the board does not show it', () => {
    const game = play(new Game('a'), 'e2e4 e7e5')
    game.resign('w', 0)
    expect(statesOf(recordOf(game.state, 0))!.at(-1)!.result).toEqual({ kind: 'resigned', winner: 'b' })
  })
  it('refuses a damaged record', () => {
    const record = recordOf(play(new Game('a'), 'e2e4 e7e5').state, 0)
    expect(statesOf({ ...record, moves: [{ from: 'e2', to: 'e5' }] } as never)).toBeNull()
  })
  it('scores and judges as seen by White', () => {
    expect(chanceOf(0)).toBe(50)
    expect(showScore(130)).toBe('+1.3')
    expect(showScore(-9997)).toBe('Mate in 3')
    expect(describeScore(-9997)).toBe('Black is winning')
    expect(markOfEnd(play(new Game('a'), FOOLS).state)).toEqual({ score: -10_000, best: null })
    expect(verdictOn({ score: 0, best: 'e2e4' }, { score: -9999, best: null }, 'w', 'g2g4')).toBe('blunder')
    expect(verdictOn({ score: 0, best: 'e7e5' }, { score: -9999, best: null }, 'b', 'a7a6')).toBe('fine')
    expect(verdictOn({ score: 0, best: 'e2e4' }, { score: 20, best: null }, 'w', 'e2e4')).toBe('best')
    expect(sanOf(new Game('a').state.fen, 'g1f3')).toBe('Nf3')
  })
  it('names a game for the list', () => {
    const game = play(new Game('a', undefined, null, { w: 'human', b: 'easy' }), FOOLS)
    expect(describeGame(game.state)).toEqual(['Computer, Easy', 'You lost by checkmate'])
  })
})

describe('daily puzzle', () => {
  const all = puzzles as Puzzle[]
  it('has a different one for each day of at least a year', () => {
    expect(all.length).toBeGreaterThanOrEqual(366)
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
  })
  it('changes at midnight on the player\'s own calendar', () => {
    const late = dayOf(new Date(2026, 11, 25, 23, 59, 59)), next = dayOf(new Date(2026, 11, 26, 0, 0, 0))
    expect(next).toBe(late + 1)
    expect(puzzleOf(late, all)).not.toBe(puzzleOf(next, all))
  })
  it('is easy on Monday and hard on Sunday', () => {
    const monday = dayOf(new Date(2026, 11, 28)), rating = (d: number) => puzzleOf(d, all).rating
    for (let w = 0; w < 105; w++) { expect(rating(monday + w * 7)).toBeLessThan(950); expect(rating(monday + w * 7 + 6)).toBeGreaterThanOrEqual(1900) }
  })
  it('refuses a wrong move but takes any mate', () => {
    const two: Puzzle = { id: 'x', fen: '6k1/5ppp/8/8/8/8/p7/RR4K1 b - - 0 1', moves: 'h7h6 b1b8', rating: 800 }
    const wrong = play(puzzleGame(two, 1), 'g1g2')
    expect(judge(two, wrong.state)).toBe('wrong')
    const mate: Puzzle = { id: 'y', fen: '6k1/5ppp/8/8/8/8/7r/RR4K1 b - - 0 1', moves: 'h2h3 b1b8', rating: 800 }
    expect(judge(mate, play(puzzleGame({ ...mate, moves: 'h2h3 a1a8' }, 1), 'b1b8').state)).toBe('solved')
  })
})
