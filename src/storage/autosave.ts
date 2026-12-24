import { usePlay } from '@/stores/game'
import { saveGame } from './saves'

/* Saves after every move, whenever the clocks stop, and every few seconds while they run. */
export function startAutosave() {
  const stop = usePlay.subscribe((now, was) => { if (now.state !== was.state) saveGame(now.state) })
  const timer = setInterval(() => { const { state } = usePlay.getState(); if (state.since !== null) saveGame(state) }, 3000)
  return () => { stop(); clearInterval(timer) }
}
