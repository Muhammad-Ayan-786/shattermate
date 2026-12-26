import { isComputer, soloSide } from './seats'
import type { DrawReason, GameState, Kind, Level, PlayedMove, Side } from './types'

export const SIDE: Record<Side, string> = { w: 'White', b: 'Black' }
export const PIECE: Record<Kind, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const DRAW: Record<DrawReason, string> = {
  stalemate: 'Draw by stalemate', 'too-few-pieces': 'Draw. Too few pieces to win',
  threefold: 'Draw. Same position three times', 'fifty-moves': 'Draw by the fifty-move rule',
  time: 'Draw. Time ran out, but the other side cannot win', agreed: 'Draw, agreed by both players',
}
const DRAW_WHY: Record<DrawReason, string> = {
  stalemate: 'Stalemate', 'too-few-pieces': 'Too few pieces to win', threefold: 'The same position three times',
  'fifty-moves': 'Fifty moves without a capture or a pawn move', time: 'Time ran out, but the other side cannot win', agreed: 'You both agreed',
}

export const other = (side: Side): Side => (side === 'w' ? 'b' : 'w')

export const LEVEL: Record<Level, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

/* What a side is called: by its colour, or "You" and "Computer" or "Friend". */
export const nameOf = ({ seats }: Pick<GameState, 'seats'>, side: Side) => (soloSide(seats) === null ? SIDE[side] : seats[side] === 'human' ? 'You' : seats[side] === 'friend' ? 'Friend' : 'Computer')
const inSentence = (s: GameState, side: Side) => { const name = nameOf(s, side); return name === 'Computer' ? 'The computer' : name === 'Friend' ? 'Your friend' : name }
const wins = (s: GameState, side: Side) => (nameOf(s, side) === 'You' ? 'You win' : `${inSentence(s, side)} wins`)

/* The end of a game as a title and one line beneath it. */
export function describeEnd(s: GameState): [string, string] {
  const { result, moves } = s
  if (!result) return ['', '']
  const turns = Math.ceil(moves.length / 2), length = `${turns} move${turns === 1 ? '' : 's'}`
  if (result.kind === 'draw') return ['Draw', DRAW_WHY[result.reason]]
  const win = wins(s, result.winner), loser = inSentence(s, other(result.winner))
  if (result.kind === 'checkmate') return ['Checkmate', `${win} in ${length}`]
  if (result.kind === 'left') return nameOf(s, result.winner) === 'You' ? ['Your friend left', `You win after ${length}`] : ['You were away', `${win}. You were gone too long`]
  return result.kind === 'time' ? ['Time', `${win}. ${loser} ran out of time`] : [win.replace('The computer', 'Computer'), `${loser} resigned after ${length}`]
}

/* A game as two short phrases for a list: who played, and how it went. */
export function describeGame(s: GameState): [string, string] {
  const me = soloSide(s.seats), { result } = s, level = me && s.seats[other(me)]
  const how = !result ? (level === 'friend' ? 'Stopped early' : 'Unfinished') : result.kind === 'draw' ? 'Draw' : `${me ? (result.winner === me ? 'You won' : 'You lost') : `${SIDE[result.winner]} won`}${{ checkmate: ' by checkmate', time: ' on time', resigned: ' by resignation', left: result.winner === me ? ', your friend left' : ', you left' }[result.kind]}`
  return [level === 'friend' ? 'Friend, online' : level && isComputer(level) ? `Computer, ${LEVEL[level]}` : 'Two Players', how]
}

export function describe(s: GameState): string {
  const end = s.result
  if (end?.kind === 'draw') return DRAW[end.reason]
  if (end) {
    const loser = inSentence(s, other(end.winner))
    return `${end.kind === 'checkmate' ? 'Checkmate' : end.kind === 'time' ? `${loser} ran out of time` : end.kind === 'left' ? `${loser} left the game` : `${loser} ${loser === 'You' ? 'resign' : 'resigns'}`}. ${wins(s, end.winner)}`
  }
  return `${s.check ? 'Check. ' : ''}${SIDE[s.turn]} to move`
}

export function describeMove(m: PlayedMove): string {
  if (m.castle) return `${SIDE[m.by]} castles ${m.to[0] === 'g' ? 'kingside' : 'queenside'}`
  return `${SIDE[m.by]} ${PIECE[m.kind]} ${m.from} to ${m.to}`
    + (m.captured ? `, takes ${PIECE[m.captured.kind]}` : '') + (m.promotion ? `, becomes a ${PIECE[m.promotion]}` : '')
}
