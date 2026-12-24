import { expect, it } from 'vitest'
import puzzles from '@/data/puzzles.json'
import { judge, partsOf, puzzleGame, solverOf, type Puzzle } from '@/core/puzzle'

/* Plays through every puzzle by the rules. Split over three files so that they run side by side. */
export function checkPuzzles(part: number, of: number) {
  it(`puzzles can all be solved, part ${part + 1} of ${of}`, () => {
    for (const p of (puzzles as Puzzle[]).filter((_, i) => i % of === part)) {
      const game = puzzleGame(p), answer = p.moves.split(' '), me = solverOf(p)
      expect(answer.length % 2, p.id).toBe(0)
      for (const [ply, move] of answer.entries()) {
        expect(judge(p, game.state), p.id).toBe(ply % 2 ? 'yours' : 'reply')
        expect(game.state.turn === me, p.id).toBe(ply % 2 === 1)
        game.play({ v: 1, gameId: game.state.id, ply, by: game.state.turn, ...partsOf(move), sentAt: 0 })
        expect(game.state.moves.length, p.id).toBe(ply + 1)
      }
      expect(judge(p, game.state), p.id).toBe('solved')
    }
  }, 60_000)
}
