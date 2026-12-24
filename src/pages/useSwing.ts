import { useEffect, useState } from 'react'
import { soloSide } from '@/core/seats'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'

const PAUSE = 280        // a breath after the piece lands
const LATEST = 2300      // never wait longer than this for the pieces

/* Two players, one screen: once a move has been shown the camera goes round to whoever is next. Play is never blocked while it does.
   Against the computer it stays with the person.
   Returns a number that changes each time the screen should darken for a handover. */
export function useSwing(): number {
  const [handover, setHandover] = useState(0)
  useEffect(() => {
    let timer = 0
    const face = (delay: number) => {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        const { state } = usePlay.getState(), { side } = useView.getState()
        if (state.result || side === state.turn || soloSide(state.seats)) return
        useView.getState().face(state.turn)
        if (useSettings.getState().dim) setHandover((n) => n + 1)
      }, delay)
    }
    const stopPlay = usePlay.subscribe((now, was) => {
      if (now.state.moves === was.state.moves) return              // only the clocks changed
      if (now.state.id !== was.state.id) { clearTimeout(timer); useView.getState().face(soloSide(now.state.seats) ?? now.state.turn) }
      else if (useSettings.getState().swing) face(LATEST)
    })
    const stopView = useView.subscribe((now, was) => {
      if (now.settled !== was.settled && now.settled && useSettings.getState().swing) face(PAUSE)
    })
    const stopSettings = useSettings.subscribe((now, was) => {
      if (now.swing === was.swing) return
      if (now.swing) face(0)
      else clearTimeout(timer)
    })
    return () => { clearTimeout(timer); stopPlay(); stopView(); stopSettings() }
  }, [])
  return handover
}
