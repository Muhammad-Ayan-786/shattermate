import type { DrawReason, GameState, Kind, PlayedMove, Side } from './types'

export const SIDE: Record<Side, string> = { w: 'White', b: 'Black' }
export const PIECE: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const DRAW: Record<DrawReason, string> = {
  stalemate: 'Draw by stalemate', 'too-few-pieces': 'Draw. Too few pieces to win',
  threefold: 'Draw. Same position three times', 'fifty-moves': 'Draw by the fifty-move rule',
}

export function describe(s: GameState): string {
  if (s.result?.kind === 'checkmate') return `Checkmate. ${SIDE[s.result.winner]} wins`
  if (s.result) return DRAW[s.result.reason]
  return `${s.check ? 'Check. ' : ''}${SIDE[s.turn]} to move`
}

export function describeMove(m: PlayedMove): string {
  if (m.castle) return `${SIDE[m.by]} castles ${m.to[0] === 'g' ? 'kingside' : 'queenside'}`
  return `${SIDE[m.by]} ${PIECE[m.kind]} ${m.from} to ${m.to}`
    + (m.captured ? `, takes ${PIECE[m.captured.kind]}` : '') + (m.promotion ? `, becomes a ${PIECE[m.promotion]}` : '')
}
