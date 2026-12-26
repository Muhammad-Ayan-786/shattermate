import { useCallback, useEffect, useState } from 'react'
import { timeLeft } from '@/core/clock'
import { isComputer } from '@/core/seats'
import { requestMove } from '@/seats/computer'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { shown } from './shown'

const HURRY = 20_000        // with less time than this left it does not wait to be polite

/* Lets the computer answer, once the last move has been seen. `held` keeps it still behind a menu.
   Returns a way to try again when the engine could not be started, otherwise null. */
export function useComputer(held: boolean): (() => void) | null {
  const { id, moves, turn, result, seats } = usePlay((s) => s.state), own = usePlay((s) => s.mode === 'game'), seat = seats[turn], ready = useView((s) => s.ready)
  const [failed, setFailed] = useState(false), [tries, setTries] = useState(0)
  useEffect(() => {
    if (!isComputer(seat) || result || held || !ready || !own) return
    const { state } = usePlay.getState(), stop = new AbortController(), hurry = timeLeft(state, turn, Date.now()) < HURRY
    setFailed(false)
    Promise.all([requestMove(state, seat, stop.signal), hurry || shown(moves.length, 380 + Math.random() * 450, stop.signal)]).then(
      ([message]) => { if (!stop.signal.aborted) usePlay.getState().submit({ ...message, sentAt: Date.now() }) },
      (e: unknown) => { if (!stop.signal.aborted) { console.warn(e); setFailed(true) } },
    )
    return () => stop.abort()
  }, [id, moves, turn, seat, result, held, ready, own, tries])
  const again = useCallback(() => { setFailed(false); setTries((n) => n + 1) }, [])
  return failed ? again : null
}
