import type { Seats, Side } from './types'

export const TWO_PLAYERS: Seats = { w: 'human', b: 'human' }

/* The person's side when they play the computer; null when two people share the board. */
export const soloSide = ({ w, b }: Seats): Side | null => (w === 'human' ? (b === 'human' ? null : 'w') : 'b')
