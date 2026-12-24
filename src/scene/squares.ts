import type { Square } from '@/core/types'

/* Square names to places on the board: a1 is at the front left as White sits. */
export const placeX = (square: Square) => square.charCodeAt(0) - 100.5
export const placeZ = (square: Square) => 4.5 - +square[1]

export function squareAt(x: number, z: number): Square | null {
  const file = Math.floor(x + 4), rank = Math.floor(4 - z) + 1
  return file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? (('abcdefgh'[file] + rank) as Square) : null
}
