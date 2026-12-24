import type { Clock, GameState, Limit, Side } from './types'

export const fullClock = ({ minutes }: Limit): Clock => ({ w: minutes * 60_000, b: minutes * 60_000 })

/* Milliseconds a side has left. Only the side to move is losing time, and only while the clock runs. */
export function timeLeft({ clock, since, turn }: Pick<GameState, 'clock' | 'since' | 'turn'>, side: Side, now: number): number {
  if (!clock) return Infinity
  return Math.max(0, clock[side] - (since !== null && side === turn ? Math.max(0, now - since) : 0))
}

/* 1:05:00, 9:05, and tenths of a second near the end */
export function showTime(ms: number): string {
  if (ms < 20_000) { const tenths = Math.ceil(ms / 100); if (tenths < 200) return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}` }
  const s = Math.ceil(ms / 1000), two = (n: number) => String(n).padStart(2, '0'), hours = Math.floor(s / 3600)
  return hours ? `${hours}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`
}

export function describeLimit(limit: Limit | null): string {
  if (!limit) return 'No time limit'
  return `${limit.minutes} minute${limit.minutes === 1 ? '' : 's'} each` + (limit.add ? `, plus ${limit.add} second${limit.add === 1 ? '' : 's'} a move` : '')
}
