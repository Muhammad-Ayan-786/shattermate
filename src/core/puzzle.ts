import { Game } from './game'
import type { GameState, Promotion, Side, Square } from './types'

/* `moves` begins with the opponent's move that sets the puzzle up; from then on the player finds every other one. */
export type Puzzle = { id: string; fen: string; moves: string; rating: number }

/* Days since 1 January 1970 on the player's own calendar, so the puzzle changes at their midnight. */
export const dayOf = (date: Date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
export const puzzleOf = (day: number, all: readonly Puzzle[]) => all[day % all.length]
export const solverOf = ({ fen }: Puzzle): Side => (fen.split(' ')[1] === 'w' ? 'b' : 'w')
export const hardness = (rating: number) => (rating < 1150 ? 'Easy' : rating < 1500 ? 'Medium' : rating < 1900 ? 'Hard' : 'Very hard')

export const partsOf = (move: string) => ({ from: move.slice(0, 2) as Square, to: move.slice(2, 4) as Square, ...(move[4] && { promotion: move[4] as Promotion }) })

/* The puzzle with its first `length` moves played. The other seat is not a person, so nobody can move its pieces. */
export function puzzleGame(puzzle: Puzzle, length = 0): Game {
  const me = solverOf(puzzle), id = `puzzle-${puzzle.id}`
  const game = new Game(id, puzzle.fen, null, { w: me === 'w' ? 'human' : 'hard', b: me === 'b' ? 'human' : 'hard' })
  for (const [ply, move] of puzzle.moves.split(' ').slice(0, length).entries()) game.play({ v: 1, gameId: id, ply, by: game.state.turn, ...partsOf(move), sentAt: 0 })
  return game
}

/* reply: the opponent moves next. yours: the player does. wrong: the last move was not the one. */
export function judge(puzzle: Puzzle, { moves, result }: GameState): 'reply' | 'yours' | 'wrong' | 'solved' {
  const answer = puzzle.moves.split(' ')
  if (result?.kind === 'checkmate' && result.winner === solverOf(puzzle)) return 'solved'          // any mate will do
  if (moves.some((m, i) => m.from + m.to + (m.promotion ?? '') !== answer[i])) return 'wrong'
  return moves.length === answer.length ? 'solved' : moves.length % 2 ? 'yours' : 'reply'
}
