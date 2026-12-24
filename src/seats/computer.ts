import { timeLeft } from '@/core/clock'
import type { GameState, Level, MoveMessage, Promotion, Square } from '@/core/types'
import { think } from '@/engine/engine'

/* A seat offers a move as a message, and the rules decide. A player over a network would offer the same message. */
export async function requestMove(state: GameState, level: Level, signal: AbortSignal): Promise<Omit<MoveMessage, 'sentAt'>> {
  const move = await think(state, level, timeLeft(state, state.turn, Date.now()), signal)
  return {
    v: 1, gameId: state.id, ply: state.moves.length, by: state.turn, from: move.slice(0, 2) as Square, to: move.slice(2, 4) as Square,
    ...(move[4] && { promotion: move[4] as Promotion }),
  }
}
