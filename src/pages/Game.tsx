import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { timeLeft } from '@/core/clock'
import { soloSide } from '@/core/seats'
import { describeEnd } from '@/core/words'
import { usePlay } from '@/stores/game'
import { PLAY_VIEW, useView } from '@/stores/view'
import { Action } from '@/ui/controls'
import { GameMenu } from '@/ui/GameMenu'
import { Hud } from '@/ui/Hud'
import { Promotion } from '@/ui/Promotion'
import { useComputer } from './useComputer'
import { useSwing } from './useSwing'

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

/* A game between two people on one screen, or against the computer. */
export function Game() {
  const spoken = usePlay((s) => s.spoken), state = usePlay((s) => s.state)
  const [menu, setMenu] = useState(false), [seen, setSeen] = useState<string | null>(null)       // the game whose ending has been looked past
  const handover = useSwing(), ended = useEnding()
  const showEnd = ended && seen !== state.id
  const retry = useComputer(menu)
  useClocks(menu || !!retry)              // no one loses time to a computer that will not start

  useEffect(() => {
    const { face, show } = useView.getState(), { state } = usePlay.getState()
    face(soloSide(state.seats) ?? state.turn); show(PLAY_VIEW)
  }, [])
  useEffect(() => { if (showEnd) useView.getState().show('end') }, [showEnd])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.target !== document.body && (e.target as HTMLElement).id !== 'board') return         // a button or panel has the keyboard
      const { step, press, cancel, chosen, cursor } = usePlay.getState()
      if (STEPS[e.key]) step(...STEPS[e.key])
      else if (e.key === 'Enter' || e.key === ' ') press()
      else if (e.key === 'Escape') { if (chosen || cursor) cancel(); else setMenu(true) }
      else return
      e.preventDefault()
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])

  const rematch = useCallback(() => {
    const { state, start } = usePlay.getState()
    start(undefined, state.limit, state.seats)
    useView.getState().show(PLAY_VIEW)
  }, [])
  const look = () => { setSeen(state.id); useView.getState().show('seat') }
  return (
    <main className="pointer-events-none absolute inset-0">
      <h1 className="sr-only">Skygambit</h1>
      {handover > 0 && <div key={handover} className="absolute inset-0 animate-[handover_2s_ease-in-out_both] bg-obsidian" />}
      {showEnd ? <Ending rematch={rematch} look={look} /> : <Hud onMenu={() => setMenu(true)} />}
      {retry && (
        <div role="alert" className="smoked pointer-events-auto absolute top-24 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 px-8 py-5 text-center">
          <p>The computer could not start. Check your connection.</p>
          <button type="button" onClick={retry} className="mt-2 min-h-11 border-b border-gold/60 hover:border-gold">Try again</button>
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

/* True a moment after the last piece has come to rest, so the ending is seen before it is named. */
function useEnding() {
  const { id, result, moves } = usePlay((s) => s.state), still = useView((s) => s.settled) >= moves.length
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (!result || !still) return
    const t = setTimeout(() => setShown(id), 1500)
    return () => clearTimeout(t)
  }, [id, result, still])
  return !!result && shown === id
}

function Ending({ rematch, look }: { rematch: () => void; look: () => void }) {
  const state = usePlay((s) => s.state), go = useNavigate(), [title, line] = describeEnd(state)
  const quiet = 'lifted min-h-12 border-b border-gold/60 px-1 text-lg transition-colors hover:border-gold'
  return (
    <section aria-labelledby="ending" className="arrive absolute inset-x-0 top-0 flex h-1/2 flex-col items-center justify-center bg-[linear-gradient(to_bottom,rgb(11_11_13/.6),transparent)] px-6 pt-6 text-center">
      <h2 id="ending" className="lifted font-title text-[clamp(3.4rem,min(11vw,17vh),8rem)] leading-none">{title}</h2>
      <p className="lifted mt-4 text-xl short:mt-1 short:text-base">{line}</p>
      <div className="pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 short:mt-2">
        <Action onClick={rematch}>Rematch</Action>
        <button type="button" className={quiet} onClick={look}>See the board</button>
        <button type="button" className={quiet} onClick={() => go('/play')}>Main menu</button>
      </div>
    </section>
  )
}
