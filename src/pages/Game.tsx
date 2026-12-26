import { useCallback, useEffect, useState } from 'react'
import { BRAND } from '@/core/brand'
import { timeLeft } from '@/core/clock'
import { soloSide } from '@/core/seats'
import { usePlay } from '@/stores/game'
import { PLAY_VIEW, useView } from '@/stores/view'
import { GameMenu } from '@/ui/GameMenu'
import { Hud } from '@/ui/Hud'
import { Promotion } from '@/ui/Promotion'
import { Ending, useEnding } from './Ending'
import { useBoardKeys } from './useBoardKeys'
import { useComputer } from './useComputer'
import { useSwing } from './useSwing'

/* A game between two people on one screen, or against the computer. */
export function Game() {
  const spoken = usePlay((s) => s.spoken), state = usePlay((s) => s.state)
  const [menu, setMenu] = useState(false), [seen, setSeen] = useState<string | null>(null)       // the game whose ending has been looked past
  const handover = useSwing(), ended = useEnding()
  const showEnd = ended && seen !== state.id
  const retry = useComputer(menu)
  useClocks(menu || !!retry)              // no one loses time to a computer that will not start

  useEffect(() => {
    usePlay.getState().leave()
    const { face, show } = useView.getState(), { state } = usePlay.getState()
    face(soloSide(state.seats) ?? state.turn); show(PLAY_VIEW)
  }, [])
  useEffect(() => { if (showEnd) useView.getState().show('end') }, [showEnd])
  useBoardKeys(useCallback(() => setMenu(true), []))

  const rematch = useCallback(() => {
    const { state, start } = usePlay.getState()
    start(undefined, state.limit, state.seats)
    useView.getState().show(PLAY_VIEW)
  }, [])
  const look = () => { setSeen(state.id); useView.getState().show('seat') }
  return (
    <main className="pointer-events-none absolute inset-0">
      <h1 className="sr-only">{BRAND.name}</h1>
      {handover > 0 && <div key={handover} className="absolute inset-0 animate-[handover_2s_ease-in-out_both] bg-obsidian" />}
      {showEnd ? <Ending again={rematch} look={look} /> : <Hud onMenu={() => setMenu(true)} />}
      {retry && (
        <div role="alert" className="smoked pointer-events-auto absolute top-24 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 px-8 py-5 text-center">
          <p>The computer could not start. Check your connection.</p>
          <button type="button" onClick={retry} className="mt-4 min-h-11 rounded-xl border border-gold/60 px-5 hover:border-gold">Try again</button>
        </div>
      )}
      <Promotion />
      <GameMenu open={menu} close={() => setMenu(false)} rematch={rematch} />
      <p className="sr-only" aria-live="polite">{spoken}</p>
    </main>
  )
}

/* The clocks run only while the game is in front of the players: not behind a menu, another tab or the loading screen. */
function useClocks(held: boolean) {
  const ready = useView((s) => s.ready), state = usePlay((s) => s.state)
  useEffect(() => {
    const { run } = usePlay.getState()
    const see = () => run(ready && !held && !document.hidden), leave = () => run(false)
    see()
    document.addEventListener('visibilitychange', see); addEventListener('pagehide', leave); addEventListener('pageshow', see)
    return () => { document.removeEventListener('visibilitychange', see); removeEventListener('pagehide', leave); removeEventListener('pageshow', see); leave() }
  }, [ready, held, state.id])
  useEffect(() => {
    if (state.since === null) return
    const t = setTimeout(() => usePlay.getState().checkTime(), timeLeft(state, state.turn, Date.now()) + 5)
    return () => clearTimeout(t)
  }, [state])
}
