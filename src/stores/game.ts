import { create } from 'zustand'
import { Game } from '@/core/game'
import { soloSide } from '@/core/seats'
import type { GameState, Limit, MoveMessage, Option, Promotion, Seats, Square } from '@/core/types'
import { describe, describeMove, PIECE, SIDE } from '@/core/words'
import { loadGame } from '@/storage/saves'
import { useView } from './view'

/* What was under the pointer: every piece along the line of sight, nearest first, and the stone behind them. */
export type Touch = { pieces: Square[]; stone: Square | null }

/* game: the player's own game. The others only borrow the board, and give it back. */
export type Mode = 'game' | 'puzzle' | 'replay' | 'online'
export type Hint = { from: Square; to?: Square }

type Play = {
  mode: Mode
  state: GameState
  held: boolean                       // nothing can be moved: the connection to the friend is lost
  hint: Hint | null                   // a move pointed out on the board
  chosen: Square | null
  options: Option[]
  cursor: Square | null
  promoting: { from: Square; to: Square } | null
  spoken: string                      // read aloud by screen readers
  start: (fen?: string, limit?: Limit | null, seats?: Seats) => void
  open: (game: Game, mode: 'game' | 'puzzle' | 'online') => void          // puts another game on the board
  refresh: () => void                                          // the server changed the game: its clocks, or its end
  hold: (held: boolean) => void
  show: (state: GameState) => void                             // shows a position of a replay
  leave: () => void                                            // back to the player's own game
  point: (hint: Hint | null) => void
  submit: (message: MoveMessage) => boolean
  run: (ticking: boolean) => void     // lets the clocks go, or holds them
  checkTime: () => void
  resign: () => void
  takeBack: () => void                // only against the computer
  tap: (touch: Touch) => void
  canTap: (touch: Touch) => boolean
  promote: (kind: Promotion | null) => void
  step: (dx: number, dy: number) => void
  press: () => void
  cancel: () => void
}

export const unfinished = ({ moves, result }: GameState) => moves.length > 0 && !result

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
let game = loadGame() ?? new Game(newId())
let own = game               // the player's own game, while something else has the board

/* Online, every move the player makes here also goes to the server. */
let post: ((message: MoveMessage) => void) | null = null
export const postMoves = (to: typeof post) => { post = to }

export const usePlay = create<Play>((set, get) => {
  const mine = (square: Square | null) => !!square && !get().held && game.pieceAt(square)?.side === game.state.turn && game.state.seats[game.state.turn] === 'human'
  const legal = (square: Square | null) => !!square && get().options.some((o) => o.to === square)
  const choose = (square: Square | null) => set({ chosen: square, options: square ? game.optionsFrom(square) : [] })

  const movable = (square: Square | null) => !!square && square !== get().chosen && mine(square) && game.optionsFrom(square).length > 0
  /* What a tap means. Pieces are tall and stand in front of each other, so a tap passes through any that can do nothing:
     at the start, a tap on the king's crown picks up the pawn seen behind it. */
  function meaning({ pieces, stone }: Touch): { go: Square } | { choose: Square } | null {
    const { chosen, promoting } = get()
    if (promoting || get().held || get().mode === 'replay' || game.state.result || game.state.seats[game.state.turn] !== 'human') return null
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
  /* The game ended without a move. */
  const over = () => set({ state: game.state, chosen: null, options: [], promoting: null, spoken: describe(game.state) })
  function go(to: Square) {
    const from = get().chosen!
    if (get().options.find((o) => o.to === to)!.promotes) set({ promoting: { from, to } })
    else send(from, to)
  }

  const clean = { chosen: null, options: [], cursor: null, promoting: null, hint: null }

  return {
    mode: 'game', held: false, hint: null, state: game.state, chosen: null, options: [], cursor: null, promoting: null, spoken: '',

    start(fen, limit = null, seats) {
      game = own = new Game(newId(), fen, limit, seats)
      set({ ...clean, mode: 'game', state: game.state, spoken: `New game. ${describe(game.state)}` })
    },
    open(next, mode) {
      game = next
      if (mode === 'game') own = next
      set({ ...clean, mode, state: game.state, spoken: describe(game.state) })
    },
    show(state) {
      const last = state.moves.at(-1)
      set({ ...clean, mode: 'replay', state, spoken: last ? `${describeMove(last)}. ${describe(state)}` : 'Start of the game' })
    },
    leave() {
      if (get().mode === 'game') return
      game = own
      set({ ...clean, mode: 'game', held: false, state: game.state, spoken: '' })
    },
    refresh() {
      if (game.state === get().state) return
      if (game.state.result && !get().state.result) over()
      else set({ state: game.state })
    },
    hold(held) { if (held !== get().held) set({ held, ...(held && { chosen: null, options: [], promoting: null }) }) },
    point: (hint) => set({ hint }),
    submit(message) {
      const answer = game.play(message)
      if (!answer.ok) {
        if (game.state.result && !get().state.result) over()          // time had already run out
        else console.warn(`Move refused: ${answer.reason}`)
        return false
      }
      const { state } = answer
      set({ state, chosen: null, options: [], promoting: null, hint: null, spoken: `${describeMove(state.moves.at(-1)!)}. ${describe(state)}` })
      if (get().mode === 'online' && state.seats[message.by] === 'human') post?.(message)
      return true
    },
    run(ticking) {
      game.run(ticking, Date.now())
      if (game.state !== get().state) set({ state: game.state })
    },
    checkTime() { if (game.checkTime(Date.now())) over() },
    takeBack() {
      const me = soloSide(game.state.seats)
      if (me && game.takeBack(me, Date.now())) set({ state: game.state, chosen: null, options: [], promoting: null, spoken: `Taken back. ${describe(game.state)}` })
    },
    resign() { game.resign(soloSide(game.state.seats) ?? game.state.turn, Date.now()); if (game.state !== get().state) over() },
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
