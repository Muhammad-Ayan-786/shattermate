import type { DrawReason, GameState, Kind, PlayedMove, Side } from './types'

export const SIDE: Record<Side, string> = { w: 'White', b: 'Black' }
export const PIECE: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const DRAW: Record<DrawReason, string> = {
  stalemate: 'Draw by stalemate', 'too-few-pieces': 'Draw. Too few pieces to win',
  threefold: 'Draw. Same position three times', 'fifty-moves': 'Draw by the fifty-move rule',
  time: 'Draw. Time ran out, but the other side cannot win',
}
const DRAW_WHY: Record<DrawReason, string> = {
  stalemate: 'Stalemate', 'too-few-pieces': 'Too few pieces to win', threefold: 'The same position three times',
  'fifty-moves': 'Fifty moves without a capture or a pawn move', time: 'Time ran out, but the other side cannot win',
}

export const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')

/* The end of a game as a title and one line beneath it. */
export function describeEnd({ result, moves }: GameState): [string, string] {
  if (!result) return ['', '']
  const turns = Math.ceil(moves.length / 2), length = `${turns} move${turns === 1 ? '' : 's'}`
  if (result.kind === 'draw') return ['Draw', DRAW_WHY[result.reason]]
  const win = `${SIDE[result.winner]} wins`
  if (result.kind === 'checkmate') return ['Checkmate', `${win} in ${length}`]
  return result.kind === 'time' ? ['Time', `${win}. ${SIDE[other(result.winner)]} ran out of time`] : [win, `${SIDE[other(result.winner)]} resigned after ${length}`]
}

export function describe(s: GameState): string {
  const end = s.result
  if (end?.kind === 'draw') return DRAW[end.reason]
  if (end) {
    const loser = SIDE[other(end.winner)]
    return `${end.kind === 'checkmate' ? 'Checkmate' : end.kind === 'time' ? `${loser} ran out of time` : `${loser} resigns`}. ${SIDE[end.winner]} wins`
  }
  return `${s.check ? 'Check. ' : ''}${SIDE[s.turn]} to move`
}

export function describeMove(m: PlayedMove): string {
  if (m.castle) return `${SIDE[m.by]} castles ${m.to[0] === 'g' ? 'kingside' : 'queenside'}`
  return `${SIDE[m.by]} ${PIECE[m.kind]} ${m.from} to ${m.to}`
    + (m.captured ? `, takes ${PIECE[m.captured.kind]}` : '') + (m.promotion ? `, becomes a ${PIECE[m.promotion]}` : '')
}
