import type { GameState, Level } from '@/core/types'
import { LEVELS, pickMove, readLine, type Line } from './levels'

/* Stockfish 19, GPL v3, in its own worker so that the picture never waits for it. The licence is in public/engine/Copying.txt */
const FILE = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`
const LOAD = 30_000, THINK = 15_000        // milliseconds before it counts as broken

let worker: Worker | null = null, loading: Promise<Worker> | null = null, set: Level | null = null
let last: Promise<unknown> = Promise.resolve()

/* Resolves with the first line starting with `word`. */
function until(w: Worker, word: string, limit: number, each: (line: string) => void = () => {}) {
  return new Promise<string>((done, fail) => {
    const end = (act: () => void) => { clearTimeout(timer); w.removeEventListener('message', hear); w.removeEventListener('error', broken); act() }
    const hear = ({ data }: MessageEvent<unknown>) => { if (typeof data !== 'string') return; each(data); if (data.startsWith(word)) end(() => done(data)) }
    const broken = () => end(() => fail(new Error('The engine stopped')))
    const timer = setTimeout(() => end(() => fail(new Error('The engine did not answer'))), limit)
    w.addEventListener('message', hear); w.addEventListener('error', broken)
  })
}

/* Loads the engine, once. Called early, while the player is still choosing a level. */
export function prepare(): Promise<Worker> {
  return loading ??= (async () => {
    const w = worker = new Worker(FILE), ready = until(w, 'uciok', LOAD)
    w.postMessage('uci')
    await ready
    return w
  })().catch((e: unknown) => { drop(); throw e })
}
function drop() { worker?.terminate(); worker = loading = set = null }

/* Asks for a move, such as "e2e4" or "a7a8q". One question at a time: a new one waits until the last has been stopped. */
export function think(state: GameState, level: Level, left: number, signal: AbortSignal): Promise<string> {
  const answer = last.then(async () => {
    signal.throwIfAborted()
    const w = await prepare()
    signal.throwIfAborted()
    const { options, go } = LEVELS[level], lines = new Map<number, Line>()
    if (set !== level) { for (const [name, value] of options) w.postMessage(`setoption name ${name} value ${value}`); set = level }
    const done = until(w, 'bestmove', THINK, (line) => readLine(line, lines)), halt = () => w.postMessage('stop')
    signal.addEventListener('abort', halt, { once: true })
    const moves = state.moves.map((m) => m.from + m.to + (m.promotion ?? '')).join(' ')
    w.postMessage(`position fen ${state.startFen}${moves && ` moves ${moves}`}`)
    w.postMessage(`go ${go}${left < Infinity ? ` movetime ${Math.max(20, Math.round(left / 25))}` : ''}`)
    try {
      const best = (await done).split(' ')[1]
      signal.throwIfAborted()
      return pickMove(level, [...lines.values()], best)
    } catch (e) {
      if (!signal.aborted) drop()                 // the next question starts a fresh engine
      throw e
    } finally { signal.removeEventListener('abort', halt) }
  })
  last = answer.catch(() => {})
  return answer
}
