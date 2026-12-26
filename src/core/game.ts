import { Chess, type Move } from 'chess.js'
import { TWO_PLAYERS } from './seats'
import { fullClock, timeLeft } from './clock'
import type { Answer, Clock, GameState, Kind, Limit, MoveMessage, Option, PlayedMove, Promotion, Result, Seats, Side, Square } from './types'

/* One game. It checks every message against the rules, and is the only thing that can change the position. */
export class Game {
  private chess: Chess
  private moves: readonly PlayedMove[] = []
  private now: GameState
  private clock: Clock | null
  private since: number | null = null
  private ticking = false
  private ended: Result | null = null
  /* False online: only the server says when somebody's time is up. */
  keepsTime = true

  constructor(readonly id: string, readonly startFen = new Chess().fen(), readonly limit: Limit | null = null, readonly seats: Seats = TWO_PLAYERS) {
    this.chess = new Chess(startFen)
    this.clock = limit && fullClock(limit)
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

  /* The clocks may stand still, for example while a menu is open. They start with the first move. */
  run(ticking: boolean, now: number) {
    if (ticking === this.ticking) return
    this.settle(now)
    this.ticking = ticking
    this.start(now)
    this.now = this.look()
  }
  /* Ends the game if the side to move has no time left. */
  checkTime(now: number): boolean {
    if (!this.keepsTime || this.now.result || !this.clock || timeLeft(this.now, this.now.turn, now) > 0) return false
    const loser = this.now.turn, winner = loser === 'w' ? 'b' : 'w'
    this.end(canMate(this.chess, winner) ? { kind: 'time', winner } : { kind: 'draw', reason: 'time' }, now)
    return true
  }
  resign(loser: Side, now: number) {
    this.conclude({ kind: 'resigned', winner: loser === 'w' ? 'b' : 'w' }, now)
  }
  /* An end that no move brings: somebody resigned or left, or both agreed on a draw. */
  conclude(result: Result, now: number) { if (!this.now.result) this.end(result, now) }
  /* Goes back to the last time `side` was to move, if it has moved at all. The time spent is not given back. */
  takeBack(side: Side, now: number): boolean {
    let length = this.moves.length - 1
    while (length >= 0 && this.moves[length].by !== side) length--
    if (length < 0 || this.now.result) return false
    this.settle(now)
    for (let n = this.moves.length; n > length; n--) this.chess.undo()
    this.moves = this.moves.slice(0, length)
    this.start(now)
    this.now = this.look()
    return true
  }
  /* What the server says both have left, at this moment. */
  setClock(clock: Clock | null, now: number) {
    this.clock = clock
    if (this.since !== null) this.since = now
    this.now = this.look()
  }
  /* For a game read back from a save, or ended by the server. */
  restore(clock: Clock | null, ended: Result | null) {
    this.clock = clock; this.since = null; this.ended = ended
    this.now = this.look()
  }

  play(message: MoveMessage): Answer {
    const no = (reason: Extract<Answer, { ok: false }>['reason']): Answer => ({ ok: false, reason })
    if (message.v !== 1) return no('wrong-version')
    if (message.gameId !== this.id) return no('wrong-game')
    if (this.now.result) return no('game-over')
    if (this.checkTime(message.sentAt)) return no('game-over')
    if (message.ply !== this.moves.length) return no('out-of-order')
    if (message.by !== this.now.turn) return no('not-your-turn')
    const matches = this.chess.moves({ verbose: true }).filter((m) => m.from === message.from && m.to === message.to)
    if (!matches.length) return no('illegal')
    if (matches[0].promotion && !message.promotion) return no('needs-promotion')
    const match = matches.find((m) => m.promotion === message.promotion)
    if (!match) return no('illegal')
    const played = this.chess.move({ from: match.from, to: match.to, promotion: match.promotion })
    this.settle(message.sentAt)
    if (this.clock) this.clock = { ...this.clock, [played.color]: this.clock[played.color] + this.limit!.add * 1000 }
    this.moves = [...this.moves, record(played)]
    this.start(message.sentAt)
    this.now = this.look()
    return { ok: true, state: this.now }
  }

  private settle(now: number) {
    if (this.clock) this.clock = { w: timeLeft(this.now, 'w', now), b: timeLeft(this.now, 'b', now) }
    this.since = null
  }
  private start(now: number) {
    this.since = this.clock && this.ticking && this.moves.length && !this.ended && !resultOf(this.chess) ? now : null
  }
  private end(result: Result, now: number) {
    this.settle(now)
    this.ended = result
    this.now = this.look()
  }

  private look(): GameState {
    const c = this.chess, turn = c.turn()
    return {
      id: this.id, startFen: this.startFen, fen: c.fen(), turn, moves: this.moves,
      check: c.isCheck() ? c.findPiece({ type: 'k', color: turn })[0] ?? null : null,
      result: this.ended ?? resultOf(c), seats: this.seats, limit: this.limit, clock: this.clock, since: this.since,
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

/* Whether a side could still mate if its opponent played as badly as possible. If not, running out of time is a draw. */
function canMate(c: Chess, side: Side): boolean {
  const all = c.board().flat().filter((p) => p !== null), mine = all.filter((p) => p.color === side && p.type !== 'k')
  if (!mine.length) return false
  if (mine.some((p) => 'prq'.includes(p.type))) return true
  if (mine.some((p) => p.type === 'n')) return mine.length > 1 || all.some((p) => p.color !== side && 'prbn'.includes(p.type))
  // bishops alone: they need one on the other colour, or something to block the king's way out
  const shades = new Set(all.filter((p) => p.type === 'b').map((p) => c.squareColor(p.square)))
  return shades.size > 1 || all.some((p) => 'pn'.includes(p.type))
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
