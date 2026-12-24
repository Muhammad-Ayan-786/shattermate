import { Chess } from 'chess.js'
import { Game } from './game'
import { gameFrom, type GameRecord } from './record'
import { TWO_PLAYERS } from './seats'
import type { GameState, Side } from './types'

/* A game as a row of positions: the start, then one after every move. Null if the record is damaged. */
export function statesOf(record: GameRecord): GameState[] | null {
  const whole = gameFrom(record)
  if (!whole) return null
  const game = new Game(record.id, record.startFen, null, record.seats ?? TWO_PLAYERS), states = [game.state]
  for (const [ply, { from, to, promotion }] of whole.state.moves.entries()) {
    game.play({ v: 1, gameId: record.id, ply, by: game.state.turn, from, to, sentAt: 0, ...(promotion && { promotion }) })
    states.push(game.state)
  }
  if (record.ended) { game.restore(null, record.ended); states[states.length - 1] = game.state }
  return states
}

/* What the engine thinks of one position. The score is in hundredths of a pawn as White sees it; 10,000 minus n means mate in n. */
export type Mark = { score: number; best: string | null }
const MATE = 9000

/* A finished position needs no engine. */
export function markOfEnd({ result, moves }: GameState): Mark | null {
  if (!result || result.kind === 'resigned' || result.kind === 'time' || (result.kind === 'draw' && result.reason === 'time')) return null
  return { score: result.kind === 'draw' ? 0 : moves.at(-1)?.by === 'w' ? 10_000 : -10_000, best: null }
}

/* White's chance of winning, 0 to 100. The curve is the one Lichess measured from real games. */
export const chanceOf = (score: number) => (Math.abs(score) > MATE ? (score > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-.00368208 * score)) - 1))

export function showScore(score: number): string {
  if (Math.abs(score) === 10_000) return 'Checkmate'
  if (Math.abs(score) > MATE) return `Mate in ${10_000 - Math.abs(score)}`
  return `${score > 0 ? '+' : score < 0 ? '−' : ''}${(Math.abs(score) / 100).toFixed(1)}`
}
export function describeScore(score: number): string {
  const chance = chanceOf(score), side = chance >= 50 ? 'White' : 'Black', lead = Math.abs(chance - 50)
  if (Math.abs(score) === 10_000) return `${side} has won`
  return lead < 5 ? 'Even' : lead < 15 ? `${side} is slightly better` : lead < 32 ? `${side} is better` : `${side} is winning`
}

export type Verdict = 'best' | 'fine' | 'inexact' | 'mistake' | 'blunder'
/* How much of its winning chance a side gave away with a move. */
export function verdictOn(before: Mark, after: Mark, by: Side, played: string): Verdict {
  if (before.best === played) return 'best'
  const lost = (chanceOf(before.score) - chanceOf(after.score)) * (by === 'w' ? 1 : -1)
  return lost >= 30 ? 'blunder' : lost >= 20 ? 'mistake' : lost >= 10 ? 'inexact' : 'fine'
}

/* "g1f3" to "Nf3" */
export function sanOf(fen: string, move: string): string {
  try { return new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }).san } catch { return move }
}
