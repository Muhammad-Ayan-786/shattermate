import { timeLeft } from './clock'
import { Game } from './game'
import type { Clock, GameState, Limit, Promotion, Result, Side, Square } from './types'

/* A game as it is kept between visits: only what cannot be worked out again from the moves. */
export type GameRecord = {
  v: 1
  id: string
  startFen: string
  limit: Limit | null
  clock: Clock | null
  moves: { from: Square; to: Square; promotion?: Promotion }[]
  ended: Result | null         // resigning and running out of time do not show in the moves
  savedAt: number
}

export function recordOf(state: GameState, now: number): GameRecord {
  const { id, startFen, limit, moves, result } = state
  return {
    v: 1, id, startFen, limit, clock: limit && { w: timeLeft(state, 'w', now), b: timeLeft(state, 'b', now) },
    moves: moves.map(({ from, to, promotion }) => ({ from, to, ...(promotion && { promotion }) })), ended: result, savedAt: now,
  }
}

/* Plays the moves again through the rules. Anything damaged gives null instead of a broken game. */
export function gameFrom(record: unknown): Game | null {
  try {
    const r = record as GameRecord
    if (r.v !== 1 || typeof r.id !== 'string' || !fits(r)) return null
    const game = new Game(r.id, r.startFen, r.limit)
    for (const [ply, { from, to, promotion }] of r.moves.entries()) {
      if (!game.play({ v: 1, gameId: r.id, ply, by: game.state.turn, from, to, sentAt: 0, ...(promotion && { promotion }) }).ok) return null
    }
    game.restore(r.clock, r.ended)
    return game
  } catch { return null }
}

const count = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
function fits({ limit, clock, ended }: GameRecord) {
  if (limit === null ? clock !== null : !(count(limit.minutes) && limit.minutes > 0 && count(limit.add) && clock && count(clock.w) && count(clock.b))) return false
  return ended === null || ended.kind === 'draw' || (['checkmate', 'resigned', 'time'].includes(ended.kind) && ['w', 'b'].includes(ended.winner as Side))
}
