import { Chess, type Move } from 'chess.js'
import type { Answer, GameState, Kind, MoveMessage, Option, PlayedMove, Promotion, Result, Side, Square } from './types'

/* One game. It checks every message against the rules, and is the only thing that can change the position. */
export class Game {
  private chess: Chess
  private moves: readonly PlayedMove[] = []
  private now: GameState

  constructor(readonly id: string, readonly startFen = new Chess().fen()) {
    this.chess = new Chess(startFen)
    this.now = this.look()
  }

  get state(): GameState { return this.now }

  pieceAt(square: Square): { kind: Kind; side: Side } | null {
    const p = this.chess.get(square)
    return p ? { kind: p.type, side: p.color } : null
  }

  optionsFrom(square: Square): Option[] {
    if (this.now.result) return []
    const seen = new Map<Square, Option>()
    // a pawn about to promote has four moves to one square: they are one option
    for (const m of this.chess.moves({ square, verbose: true })) seen.set(m.to, { to: m.to, captures: !!m.captured, promotes: !!m.promotion })
    return [...seen.values()]
  }

  play(message: MoveMessage): Answer {
    const no = (reason: Extract<Answer, { ok: false }>['reason']): Answer => ({ ok: false, reason })
    if (message.v !== 1) return no('wrong-version')
    if (message.gameId !== this.id) return no('wrong-game')
    if (this.now.result) return no('game-over')
    if (message.ply !== this.moves.length) return no('out-of-order')
    if (message.by !== this.now.turn) return no('not-your-turn')
    const matches = this.chess.moves({ verbose: true }).filter((m) => m.from === message.from && m.to === message.to)
    if (!matches.length) return no('illegal')
    if (matches[0].promotion && !message.promotion) return no('needs-promotion')
    const match = matches.find((m) => m.promotion === message.promotion)
    if (!match) return no('illegal')
    const played = this.chess.move({ from: match.from, to: match.to, promotion: match.promotion })
    this.moves = [...this.moves, record(played)]
    this.now = this.look()
    return { ok: true, state: this.now }
  }

  private look(): GameState {
    const c = this.chess, turn = c.turn()
    return {
      id: this.id, startFen: this.startFen, fen: c.fen(), turn, moves: this.moves,
      check: c.isCheck() ? c.findPiece({ type: 'k', color: turn })[0] ?? null : null,
      result: resultOf(c),
    }
  }
}

function resultOf(c: Chess): Result | null {
  if (c.isCheckmate()) return { kind: 'checkmate', winner: c.turn() === 'w' ? 'b' : 'w' }
  if (c.isStalemate()) return { kind: 'draw', reason: 'stalemate' }
  if (c.isInsufficientMaterial()) return { kind: 'draw', reason: 'too-few-pieces' }
  if (c.isThreefoldRepetition()) return { kind: 'draw', reason: 'threefold' }
  if (c.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty-moves' }
  return null
}

function record(m: Move): PlayedMove {
  const out: PlayedMove = { by: m.color, kind: m.piece, from: m.from, to: m.to, san: m.san }
  if (m.captured) out.captured = { kind: m.captured, on: (m.isEnPassant() ? m.to[0] + m.from[1] : m.to) as Square }
  if (m.promotion) out.promotion = m.promotion as Promotion
  if (m.isKingsideCastle() || m.isQueensideCastle()) {
    const short = m.isKingsideCastle(), rank = m.from[1]
    out.castle = { from: ((short ? 'h' : 'a') + rank) as Square, to: ((short ? 'f' : 'd') + rank) as Square }
  }
  return out
}
