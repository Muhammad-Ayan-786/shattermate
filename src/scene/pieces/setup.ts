/* Where everything stands at the start of a game. The look test shows only this. */
export type Kind = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king'
export type Placed = { kind: Kind; white: boolean; x: number; z: number }

const BACK: Kind[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook']

export const START: Placed[] = BACK.flatMap((kind, file): Placed[] => {
  const x = file - 3.5
  return [
    { kind, white: true, x, z: 3.5 }, { kind: 'pawn', white: true, x, z: 2.5 },
    { kind: 'pawn', white: false, x, z: -2.5 }, { kind, white: false, x, z: -3.5 },
  ]
})

export const RADIUS: Record<Kind, number> = { pawn: .315, rook: .36, knight: .36, bishop: .345, queen: .385, king: .395 }
