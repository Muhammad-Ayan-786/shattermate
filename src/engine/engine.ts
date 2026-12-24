import type { GameState, Level } from '@/core/types'
import type { Mark } from '@/core/replay'
import { LEVELS, pickMove, readLine, type Line } from './levels'

/* Stockfish 19, GPL v3, in its own worker so that the picture never waits for it. The licence is in public/engine/Copying.txt */
const FILE = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`
const LOAD = 30_000, THINK = 15_000        // milliseconds before it counts as broken

let worker: Worker | null = null, loading: Promise<Worker> | null = null, set: Level | 'full' | null = null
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

const FULL: [string, string | number][] = [['UCI_LimitStrength', 'false'], ['MultiPV', 1]]

/* One question at a time: a new one waits until the last has been stopped. Resolves with the engine's choice and the lines it weighed. */
function ask(state: GameState, strength: Level | 'full', go: string, signal: AbortSignal): Promise<{ best: string; lines: Line[] }> {
  const answer = last.then(async () => {
    signal.throwIfAborted()
    const w = await prepare()
    signal.throwIfAborted()
    const lines = new Map<number, Line>()
    if (set !== strength) { for (const [name, value] of strength === 'full' ? FULL : LEVELS[strength].options) w.postMessage(`setoption name ${name} value ${value}`); set = strength }
    const done = until(w, 'bestmove', THINK, (line) => readLine(line, lines)), halt = () => w.postMessage('stop')
    signal.addEventListener('abort', halt, { once: true })
    const moves = state.moves.map((m) => m.from + m.to + (m.promotion ?? '')).join(' ')
    w.postMessage(`position fen ${state.startFen}${moves && ` moves ${moves}`}`)
    w.postMessage(`go ${go}`)
    try {
      const best = (await done).split(' ')[1]
      signal.throwIfAborted()
      return { best, lines: [...lines.values()] }
    } catch (e) {
      if (!signal.aborted) drop()                 // the next question starts a fresh engine
      throw e
    } finally { signal.removeEventListener('abort', halt) }
  })
  last = answer.catch(() => {})
  return answer
}

/* The move a player of this level would make, such as "e2e4" or "a7a8q". `left`: milliseconds on its clock. */
export async function think(state: GameState, level: Level, left: number, signal: AbortSignal): Promise<string> {
  const { best, lines } = await ask(state, level, `${LEVELS[level].go}${left < Infinity ? ` movetime ${Math.max(20, Math.round(left / 25))}` : ''}`, signal)
  return pickMove(level, lines, best)
}

/* What the engine at full strength makes of a position. Counted in positions, not seconds, so every device gets the same answer. */
export async function analyse(state: GameState, signal: AbortSignal): Promise<Mark> {
  const { best, lines } = await ask(state, 'full', 'nodes 60000', signal)
  if (!lines.length) throw new Error('The engine gave no score')
  return { score: lines[0].score * (state.turn === 'w' ? 1 : -1), best }
}
