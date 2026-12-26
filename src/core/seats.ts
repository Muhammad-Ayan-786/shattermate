import type { Level, Seat, Seats, Side } from './types'

export const TWO_PLAYERS: Seats = { w: 'human', b: 'human' }

/* The person's side when they play the computer or a friend elsewhere; null when two people share the board. */
export const soloSide = ({ w, b }: Seats): Side | null => (w === 'human' ? (b === 'human' ? null : 'w') : 'b')

export const isComputer = (seat: Seat): seat is Level => seat !== 'human' && seat !== 'friend'
