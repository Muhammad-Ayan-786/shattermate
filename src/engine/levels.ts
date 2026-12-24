import type { Level } from '@/core/types'

/* A move the engine looked at, with its score in hundredths of a pawn for the side to move. */
export type Line = { move: string; score: number }
type Plan = {
  options: [string, string | number][]
  go: string                          // how far the engine looks. Counted in positions, not seconds, so a slow phone plays as well as a fast desktop
  spread: number                      // how freely it picks between good and less good moves, in hundredths of a pawn. 0: the engine decides
  slip: { often: number; spread: number; worst: number }      // now and then it is careless, but never by more than `worst`
}

/* Measured with tools/match.mjs. Rerun it after changing a number here. */
export const LEVELS: Record<Level, Plan> = {
  easy: { options: [['UCI_LimitStrength', 'false'], ['MultiPV', 60]], go: 'depth 1', spread: 200, slip: { often: .35, spread: 550, worst: 1500 } },
  medium: { options: [['UCI_LimitStrength', 'false'], ['MultiPV', 60]], go: 'depth 3', spread: 90, slip: { often: .18, spread: 250, worst: 500 } },
  hard: { options: [['MultiPV', 1], ['UCI_LimitStrength', 'true'], ['UCI_Elo', 2300]], go: 'nodes 60000', spread: 0, slip: { often: 0, spread: 1, worst: 0 } },
}

/* Reads one line of engine talk into the list of moves it is weighing. */
export function readLine(text: string, lines: Map<number, Line>) {
  const m = /^info depth \d+ .*?multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).* pv (\S+)/.exec(text)
  if (!m) return
  const n = +m[3]
  lines.set(+m[1], { move: m[4], score: m[2] === 'cp' ? n : n > 0 ? 10_000 - n : -10_000 - n })
}

/* Picks a move the way a player of this level might. `best` is the engine's own choice. */
export function pickMove(level: Level, lines: Line[], best: string, random: () => number = Math.random): string {
  const { spread, slip } = LEVELS[level]
  if (!spread || lines.length < 2) return best
  const top = Math.max(...lines.map((l) => l.score)), careless = random() < slip.often
  const width = careless ? slip.spread : spread, limit = careless ? slip.worst : spread * 4
  const fair = lines.filter((l) => top - l.score <= limit), weights = fair.map((l) => Math.exp((l.score - top) / width))
  let at = random() * weights.reduce((a, b) => a + b, 0)
  return (fair.find((_, i) => (at -= weights[i]) <= 0) ?? fair[0]).move
}
