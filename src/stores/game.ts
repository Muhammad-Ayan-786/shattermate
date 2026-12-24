import { create } from 'zustand'
import { Game } from '@/core/game'
import type { GameState, MoveMessage, Option, Promotion, Square } from '@/core/types'
import { describe, describeMove, PIECE, SIDE } from '@/core/words'
import { useView } from './view'

/* What was under the pointer: every piece along the line of sight, nearest first, and the stone behind them. */
export type Touch = { pieces: Square[]; stone: Square | null }

type Play = {
  state: GameState
  chosen: Square | null
  options: Option[]
  cursor: Square | null
  promoting: { from: Square; to: Square } | null
  spoken: string                      // read aloud by screen readers
  start: (fen?: string) => void
  submit: (message: MoveMessage) => boolean
  tap: (touch: Touch) => void
  canTap: (touch: Touch) => boolean
  promote: (kind: Promotion | null) => void
  step: (dx: number, dy: number) => void
  press: () => void
  cancel: () => void
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
let game = new Game(newId())

export const usePlay = create<Play>((set, get) => {
  const mine = (square: Square | null) => !!square && game.pieceAt(square)?.side === game.state.turn
  const legal = (square: Square | null) => !!square && get().options.some((o) => o.to === square)
  const choose = (square: Square | null) => set({ chosen: square, options: square ? game.optionsFrom(square) : [] })

  const movable = (square: Square | null) => !!square && square !== get().chosen && mine(square) && game.optionsFrom(square).length > 0
  /* What a tap means. Pieces are tall and stand in front of each other, so a tap passes through any that can do nothing:
     at the start, a tap on the king's crown picks up the pawn seen behind it. */
  function meaning({ pieces, stone }: Touch): { go: Square } | { choose: Square } | null {
    const { chosen, promoting } = get()
    if (promoting || game.state.result) return null
    for (const square of stone ? [...pieces, stone] : pieces) {
      if (legal(square)) return { go: square }
      if (movable(square)) return { choose: square }
    }
    const stuck = pieces.find((square) => square !== chosen && mine(square))
    return stuck ? { choose: stuck } : null
  }

  function send(from: Square, to: Square, promotion?: Promotion) {
    const { id, moves, turn } = game.state
    get().submit({ v: 1, gameId: id, ply: moves.length, by: turn, from, to, sentAt: Date.now(), ...(promotion && { promotion }) })
  }
  function go(to: Square) {
    const from = get().chosen!
    if (get().options.find((o) => o.to === to)!.promotes) set({ promoting: { from, to } })
    else send(from, to)
  }

  return {
    state: game.state, chosen: null, options: [], cursor: null, promoting: null, spoken: '',

    start(fen) {
      game = new Game(newId(), fen)
      set({ state: game.state, chosen: null, options: [], cursor: null, promoting: null, spoken: `New game. ${describe(game.state)}` })
    },
    submit(message) {
      const answer = game.play(message)
      if (!answer.ok) { console.warn(`Move refused: ${answer.reason}`); return false }
      const { state } = answer
      set({ state, chosen: null, options: [], promoting: null, spoken: `${describeMove(state.moves.at(-1)!)}. ${describe(state)}` })
      return true
    },
    canTap: (touch) => !!meaning(touch),
    tap(touch) {
      if (get().promoting) return
      set({ cursor: null })
      const act = meaning(touch)
      if (act && 'go' in act) go(act.go)
      else choose(act ? act.choose : null)
    },
    promote(kind) {
      const p = get().promoting
      if (!p) return
      set({ promoting: null })
      if (kind) send(p.from, p.to, kind)
      else choose(null)
    },

    /* Arrow keys walk a marker over the squares, as seen from the side the camera is on. */
    step(dx, dy) {
      if (get().promoting) return
      const near = useView.getState().side, flip = near === 'w' ? 1 : -1
      let cursor = get().cursor
      if (!cursor) cursor = get().chosen ?? (near === 'w' ? 'e2' : 'e7')
      else {
        const file = Math.min(7, Math.max(0, 'abcdefgh'.indexOf(cursor[0]) + dx * flip))
        const rank = Math.min(8, Math.max(1, +cursor[1] + dy * flip))
        cursor = ('abcdefgh'[file] + rank) as Square
      }
      const p = game.pieceAt(cursor)
      set({ cursor, spoken: `${cursor}, ${p ? `${SIDE[p.side]} ${PIECE[p.kind]}` : 'empty'}${legal(cursor) ? ', can move here' : ''}` })
    },
    press() {
      const { cursor, chosen, promoting } = get()
      if (!cursor || promoting) return
      if (legal(cursor)) go(cursor)
      else choose(mine(cursor) && cursor !== chosen ? cursor : null)
    },
    cancel() { if (!get().promoting) { choose(null); set({ cursor: null }) } },
  }
})
