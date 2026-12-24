import { useCallback, useEffect, useState } from 'react'
import { timeLeft } from '@/core/clock'
import { requestMove } from '@/seats/computer'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'

const HURRY = 20_000        // with less time than this left it does not wait to be polite
const LATEST = 2600         // never wait longer than this for the pieces

/* Lets the computer answer, once the last move has been seen. `held` keeps it still behind a menu.
   Returns a way to try again when the engine could not be started, otherwise null. */
export function useComputer(held: boolean): (() => void) | null {
  const { id, moves, turn, result, seats } = usePlay((s) => s.state), seat = seats[turn], ready = useView((s) => s.ready)
  const [failed, setFailed] = useState(false), [tries, setTries] = useState(0)
  useEffect(() => {
    if (seat === 'human' || result || held || !ready) return
    const { state } = usePlay.getState(), stop = new AbortController(), hurry = timeLeft(state, turn, Date.now()) < HURRY
    setFailed(false)
    Promise.all([requestMove(state, seat, stop.signal), hurry || shown(moves.length, stop.signal)]).then(
      ([message]) => { if (!stop.signal.aborted) usePlay.getState().submit({ ...message, sentAt: Date.now() }) },
      (e: unknown) => { if (!stop.signal.aborted) { console.warn(e); setFailed(true) } },
    )
    return () => stop.abort()
  }, [id, moves, turn, seat, result, held, ready, tries])
  const again = useCallback(() => { setFailed(false); setTries((n) => n + 1) }, [])
  return failed ? again : null
}

/* Resolves a short, slightly uneven breath after the pieces have come to rest. */
function shown(moves: number, signal: AbortSignal) {
  return new Promise<void>((done) => {
    let breath = 0
    const rested = () => { if (!breath && useView.getState().settled >= moves) { off(); breath = window.setTimeout(done, 380 + Math.random() * 450) } }
    const off = useView.subscribe(rested), latest = setTimeout(done, LATEST)
    signal.addEventListener('abort', () => { off(); clearTimeout(breath); clearTimeout(latest); done() }, { once: true })
    rested()
  })
}
