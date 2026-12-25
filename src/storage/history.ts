import { clear, createStore, del, entries, get, set } from 'idb-keyval'
import { recordOf, type GameRecord } from '@/core/record'
import type { Mark } from '@/core/replay'
import type { GameState } from '@/core/types'

/* Every game that had at least one move, kept on this device. */
const games = createStore('skygambit', 'games'), marks = createStore('skygambit-analysis', 'marks')

let writing: Promise<unknown> = Promise.resolve()
/* One at a time and in order, so that reading always sees the latest. A private window may refuse: play goes on. */
const queue = (work: () => Promise<unknown>) => { writing = writing.then(work).catch((e: unknown) => console.warn('History was not saved', e)) }

const waiting = new Map<string, GameRecord>()
export function keepGame(state: GameState) {
  if (state.moves.length) {
    const queued = waiting.has(state.id)
    waiting.set(state.id, recordOf(state, Date.now()))
    if (!queued) queue(() => { const r = waiting.get(state.id)!; waiting.delete(state.id); return set(r.id, r, games) })
  } else queue(() => del(state.id, games))         // every move was taken back
}
export async function listGames(): Promise<GameRecord[]> {
  await writing
  return (await entries<string, GameRecord>(games)).map(([, r]) => r).filter((r) => Number.isFinite(r?.savedAt)).sort((a, b) => b.savedAt - a.savedAt)
}
export async function readGame(id: string): Promise<GameRecord | undefined> { await writing; return get(id, games) }
export async function dropGame(id: string) { queue(() => del(id, games)); queue(() => del(id, marks)); await writing }
export async function dropAll() { queue(() => clear(games)); queue(() => clear(marks)); await writing }

/* Analysis takes a while, so it is kept too. `line` is the moves it belongs to: a game may have gone on since. */
export function keepMarks(id: string, line: string, found: (Mark | null)[]) { queue(() => set(id, { v: 1, line, found }, marks)) }
export async function readMarks(id: string, line: string): Promise<(Mark | null)[] | null> {
  await writing
  const kept = await get<{ v: 1; line: string; found: (Mark | null)[] }>(id, marks).catch(() => undefined)
  if (kept?.v !== 1 || !(line === kept.line || line.startsWith(`${kept.line} `))) return null
  return kept.found
}
