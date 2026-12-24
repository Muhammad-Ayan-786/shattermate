import { useCallback, useEffect, useRef, useState } from 'react'
import { markOfEnd, type Mark } from '@/core/replay'
import type { GameState } from '@/core/types'
import { analyse } from '@/engine/engine'
import { keepMarks, readMarks } from '@/storage/history'

/* Works through a game position by position, the one being looked at first. Nothing runs until `on`. */
export function useAnalysis(states: GameState[], at: number, on: boolean) {
  const [marks, setMarks] = useState<(Mark | null)[]>([]), [failed, setFailed] = useState(false), [tries, setTries] = useState(0)
  const here = useRef(at)
  useEffect(() => { here.current = at }, [at])
  useEffect(() => {
    if (!on) return
    const stop = new AbortController(), { signal } = stop, { id } = states[0], line = states.at(-1)!.moves.map((m) => m.from + m.to + (m.promotion ?? '')).join(' ')
    const found: (Mark | null)[] = states.map(markOfEnd)
    let fresh = 0
    setFailed(false)
    const work = async () => {
      const kept = await readMarks(id, line).catch(() => null)
      kept?.forEach((m, i) => { if (i < found.length) found[i] ??= m })
      while (!signal.aborted) {
        setMarks([...found])
        // this position, the one before it (to judge the move between them), then the rest in order
        const next = [here.current, here.current - 1, ...states.keys()].find((i) => i >= 0 && !found[i])
        if (next === undefined) break
        found[next] = await analyse(states[next], signal)
        fresh++
      }
    }
    work().catch((e: unknown) => { if (!signal.aborted) { console.warn(e); setFailed(true) } }).finally(() => { if (fresh) keepMarks(id, line, found) })
    return () => stop.abort()
  }, [states, on, tries])
  const again = useCallback(() => setTries((n) => n + 1), [])
  return { marks, again: failed ? again : null }
}
