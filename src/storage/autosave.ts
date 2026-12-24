import { usePlay } from '@/stores/game'
import { keepGame, readGame } from './history'
import { saveGame } from './saves'

/* Saves after every move, whenever the clocks stop, and every few seconds while they run.
   Replays and puzzles are on the board too, but they are not the player's game. */
export function startAutosave() {
  const { state } = usePlay.getState()
  // the page may have closed before History was written
  if (state.moves.length) readGame(state.id).then((kept) => { if ((kept?.moves.length ?? 0) < state.moves.length || (state.result && !kept?.ended)) keepGame(state) }).catch(() => {})
  const stop = usePlay.subscribe((now, was) => {
    if (now.mode !== 'game' || was.mode !== 'game' || now.state === was.state) return
    const { state } = now, before = was.state, same = state.id === before.id
    saveGame(state)
    if (same ? state.moves !== before.moves || state.result !== before.result || (before.since !== null && state.since === null) : state.moves.length) keepGame(state)
  })
  const timer = setInterval(() => { const { state, mode } = usePlay.getState(); if (mode === 'game' && state.since !== null) saveGame(state) }, 3000)
  return () => { stop(); clearInterval(timer) }
}
