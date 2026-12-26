import { timeLeft } from './clock'
import { Game } from './game'
import { TWO_PLAYERS } from './seats'
import type { Clock, GameState, Limit, Promotion, Result, Seats, Side, Square } from './types'

/* A game as it is kept between visits: only what cannot be worked out again from the moves. */
export type GameRecord = {
  v: 1
  id: string
  startFen: string
  seats?: Seats                // games saved before there was a computer do not have it
  limit: Limit | null
  clock: Clock | null
  moves: { from: Square; to: Square; promotion?: Promotion }[]
  ended: Result | null         // resigning and running out of time do not show in the moves
  savedAt: number
}

export function recordOf(state: GameState, now: number): GameRecord {
  const { id, startFen, seats, limit, moves, result } = state
  return {
    v: 1, id, startFen, seats, limit, clock: limit && { w: timeLeft(state, 'w', now), b: timeLeft(state, 'b', now) },
    moves: moves.map(({ from, to, promotion }) => ({ from, to, ...(promotion && { promotion }) })), ended: result, savedAt: now,
  }
}

/* Plays the moves again through the rules. Anything damaged gives null instead of a broken game. */
export function gameFrom(record: unknown): Game | null {
  try {
    const r = record as GameRecord
    if (r.v !== 1 || typeof r.id !== 'string' || !fits(r)) return null
    const game = new Game(r.id, r.startFen, r.limit, r.seats ?? TWO_PLAYERS)
    for (const [ply, { from, to, promotion }] of r.moves.entries()) {
      if (!game.play({ v: 1, gameId: r.id, ply, by: game.state.turn, from, to, sentAt: 0, ...(promotion && { promotion }) }).ok) return null
    }
    game.restore(r.clock, r.ended)
    return game
  } catch { return null }
}

const count = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const seated = (s: unknown) => ['human', 'friend', 'easy', 'medium', 'hard'].includes(s as string)
function fits({ limit, clock, ended, seats }: GameRecord) {
  if (seats && !(seated(seats.w) && seated(seats.b) && (seats.w === 'human' || seats.b === 'human'))) return false
  if (limit === null ? clock !== null : !(count(limit.minutes) && limit.minutes > 0 && count(limit.add) && clock && count(clock.w) && count(clock.b))) return false
  return ended === null || ended.kind === 'draw' || (['checkmate', 'resigned', 'time', 'left'].includes(ended.kind) && ['w', 'b'].includes(ended.winner as Side))
}
