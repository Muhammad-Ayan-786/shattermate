/* Plain data only. Everything here can be saved or sent to another computer as JSON. */
export type Side = 'w' | 'b'
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type Promotion = 'q' | 'r' | 'b' | 'n'
export type Square = `${'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'}${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`

/* The only way to change a game. Later the same message can arrive over a network. */
export type MoveMessage = {
  v: 1
  gameId: string
  ply: number                       // moves played before this one: refuses repeats and moves out of order
  by: Side
  from: Square
  to: Square
  promotion?: Promotion
  sentAt: number
  clock?: { w: number; b: number }  // milliseconds left
}

/* A move that was played, with everything needed to show it. */
export type PlayedMove = {
  by: Side
  kind: Kind
  from: Square
  to: Square
  san: string
  captured?: { kind: Kind; on: Square }     // en passant takes a pawn that is not on `to`
  promotion?: Promotion
  castle?: { from: Square; to: Square }     // the rook's part of castling
}

export type DrawReason = 'stalemate' | 'too-few-pieces' | 'threefold' | 'fifty-moves'
export type Result = { kind: 'checkmate'; winner: Side } | { kind: 'draw'; reason: DrawReason }

export type GameState = {
  id: string
  startFen: string
  fen: string
  turn: Side
  moves: readonly PlayedMove[]
  check: Square | null              // where the king in check stands
  result: Result | null
}

/* One square a piece may go to. */
export type Option = { to: Square; captures: boolean; promotes: boolean }

export type Refusal = 'wrong-version' | 'wrong-game' | 'out-of-order' | 'game-over' | 'not-your-turn' | 'needs-promotion' | 'illegal'
export type Answer = { ok: true; state: GameState } | { ok: false; reason: Refusal }
