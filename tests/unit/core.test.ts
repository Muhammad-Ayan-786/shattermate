import { describe, expect, it } from 'vitest'
import { Game } from '@/core/game'
import type { MoveMessage, Promotion, Square } from '@/core/types'

const send = (g: Game, from: string, to: string, more: Partial<MoveMessage> = {}) =>
  g.play({ v: 1, gameId: g.id, ply: g.state.moves.length, by: g.state.turn, from: from as Square, to: to as Square, sentAt: 0, ...more })
/* 'e2e4 e7e5 a7a8q' */
const play = (g: Game, line: string) => {
  for (const m of line.split(' ')) {
    const a = send(g, m.slice(0, 2), m.slice(2, 4), m[4] ? { promotion: m[4] as Promotion } : {})
    if (!a.ok) throw new Error(`${m}: ${a.reason}`)
  }
  return g
}
const from = (fen: string) => new Game('t', fen)
const ends = (g: Game) => g.state.result

describe('messages', () => {
  it('plays a legal move and passes the turn', () => {
    const g = new Game('t'), a = send(g, 'e2', 'e4')
    expect(a.ok).toBe(true)
    expect(g.state).toMatchObject({ turn: 'b', check: null, result: null, moves: [{ by: 'w', kind: 'p', from: 'e2', to: 'e4', san: 'e4' }] })
  })
  it('refuses anything else, and changes nothing', () => {
    const g = play(new Game('t'), 'e2e4'), before = g.state
    expect(send(g, 'e7', 'e5', { gameId: 'other' })).toEqual({ ok: false, reason: 'wrong-game' })
    expect(send(g, 'e7', 'e5', { ply: 0 })).toEqual({ ok: false, reason: 'out-of-order' })
    expect(send(g, 'e7', 'e5', { ply: 2 })).toEqual({ ok: false, reason: 'out-of-order' })
    expect(send(g, 'd2', 'd4', { by: 'w' })).toEqual({ ok: false, reason: 'not-your-turn' })
    expect(send(g, 'e7', 'e4')).toEqual({ ok: false, reason: 'illegal' })
    expect(send(g, 'd2', 'd4')).toEqual({ ok: false, reason: 'illegal' })
    expect(send(g, 'e7', 'e5', { v: 2 as 1 })).toEqual({ ok: false, reason: 'wrong-version' })
    expect(send(g, 'e7', 'e5', { promotion: 'q' })).toEqual({ ok: false, reason: 'illegal' })
    expect(g.state).toBe(before)
  })
  it('refuses the same message twice', () => {
    const g = new Game('t'), m: MoveMessage = { v: 1, gameId: 't', ply: 0, by: 'w', from: 'e2', to: 'e4', sentAt: 0 }
    expect(g.play(m).ok).toBe(true)
    expect(g.play(m)).toEqual({ ok: false, reason: 'out-of-order' })
  })
  it('gives the same game after a trip through JSON', () => {
    const line = 'e2e4 d7d5 e4d5 g8f6 f1b5 c7c6 d5c6 b7c6 b5c6 b8c6 g1f3 e7e5 e1g1'.split(' ')
    const a = play(new Game('t'), line.join(' ')), b = new Game('t')
    a.state.moves.forEach((m, ply) => b.play(JSON.parse(JSON.stringify({ v: 1, gameId: 't', ply, by: m.by, from: m.from, to: m.to, sentAt: 0 }))))
    expect(b.state).toEqual(a.state)
    expect(JSON.parse(JSON.stringify(a.state))).toEqual(a.state)
  })
})

describe('special moves', () => {
  const open = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'
  it('castles both ways, and says where the rook goes', () => {
    expect(play(from(open), 'e1g1').state.moves[0].castle).toEqual({ from: 'h1', to: 'f1' })
    expect(play(from(open), 'e1c1 e8c8').state.moves[1].castle).toEqual({ from: 'a8', to: 'd8' })
  })
  it('will not castle out of, through or into check, or after the king has moved', () => {
    const options = (fen: string) => from(fen).optionsFrom('e1').map((o) => o.to)
    expect(options('4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1')).not.toContain('g1')
    expect(options('4k3/8/8/8/5r2/8/8/R3K2R w KQ - 0 1')).not.toContain('g1')
    expect(options('4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1')).not.toContain('g1')
    expect(options('4k3/8/8/8/6r1/8/8/R3K2R w KQ - 0 1')).toContain('c1')
    expect(play(from(open), 'e1d1 a7a6 d1e1 a6a5').optionsFrom('e1').map((o) => o.to)).not.toContain('g1')
  })
  it('takes en passant only at once, and removes the right pawn', () => {
    const g = play(new Game('t'), 'e2e4 a7a6 e4e5 d7d5')
    expect(g.optionsFrom('e5')).toContainEqual({ to: 'd6', captures: true, promotes: false })
    expect(play(g, 'e5d6').state.moves.at(-1)!.captured).toEqual({ kind: 'p', on: 'd5' })
    expect(g.pieceAt('d5')).toBeNull()
    expect(play(new Game('t'), 'e2e4 a7a6 e4e5 d7d5 h2h3 h7h6').optionsFrom('e5').map((o) => o.to)).not.toContain('d6')
  })
  it('promotes to each piece, asks when none is named, and lists one option per square', () => {
    const fen = '1n5k/P7/8/8/8/8/8/K7 w - - 0 1'
    for (const p of ['q', 'r', 'b', 'n'] as const) {
      const g = play(from(fen), `a7a8${p}`)
      expect(g.pieceAt('a8')).toEqual({ kind: p, side: 'w' })
    }
    expect(send(from(fen), 'a7', 'a8')).toEqual({ ok: false, reason: 'needs-promotion' })
    expect(from(fen).optionsFrom('a7')).toHaveLength(2)
  })
})

describe('check and the end of the game', () => {
  it('names the square of the king in check', () => {
    expect(play(new Game('t'), 'e2e4 f7f6 d1h5').state).toMatchObject({ check: 'e8', result: null })
  })
  it('sees checkmate, then takes no more moves', () => {
    const g = play(new Game('t'), 'f2f3 e7e5 g2g4 d8h4')
    expect(ends(g)).toEqual({ kind: 'checkmate', winner: 'b' })
    expect(g.optionsFrom('a2')).toEqual([])
    expect(send(g, 'a2', 'a3')).toEqual({ ok: false, reason: 'game-over' })
  })
  it('sees stalemate', () => {
    expect(ends(play(from('7k/8/5KQ1/8/8/8/8/8 w - - 0 1'), 'g6f7'))).toEqual({ kind: 'draw', reason: 'stalemate' })
  })
  it('sees too few pieces, and does not call it early', () => {
    const drawn = { kind: 'draw', reason: 'too-few-pieces' }
    expect(ends(play(from('7k/8/8/8/8/8/1p6/K7 w - - 0 1'), 'a1b2'))).toEqual(drawn)
    expect(ends(from('7k/8/8/8/8/8/8/KB6 w - - 0 1'))).toEqual(drawn)
    expect(ends(from('7k/8/8/8/8/8/8/KN6 w - - 0 1'))).toEqual(drawn)
    expect(ends(from('5b1k/8/8/8/8/8/8/K1B5 w - - 0 1'))).toEqual(drawn)      // bishops on the same colour
    expect(ends(from('4b2k/8/8/8/8/8/8/K1B5 w - - 0 1'))).toBeNull()          // opposite colours can still mate
    expect(ends(from('7k/8/8/8/8/8/8/KR6 w - - 0 1'))).toBeNull()
  })
  it('sees the same position three times', () => {
    const g = play(new Game('t'), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1')
    expect(ends(g)).toBeNull()
    expect(ends(play(g, 'f6g8'))).toEqual({ kind: 'draw', reason: 'threefold' })
  })
  it('does not count positions whose castling rights differ', () => {
    // the first two king moves lose the right to castle, so the start position never comes back
    const g = play(from('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'), 'e1d1 e8d8 d1e1 d8e8 e1d1 e8d8 d1e1 d8e8')
    expect(ends(g)).toBeNull()
  })
  it('sees fifty moves without a pawn move or a capture', () => {
    const g = from('7k/8/8/8/8/8/R7/K7 w - - 98 80')
    expect(ends(play(g, 'a2b2'))).toBeNull()
    expect(ends(play(g, 'h8h7'))).toEqual({ kind: 'draw', reason: 'fifty-moves' })
  })
  it('lets checkmate win over the fifty-move rule', () => {
    expect(ends(play(from('7k/R7/8/8/8/8/1R6/K7 w - - 99 80'), 'b2b8'))).toEqual({ kind: 'checkmate', winner: 'w' })
  })
})
