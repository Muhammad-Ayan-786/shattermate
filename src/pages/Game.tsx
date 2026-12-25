import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { BRAND } from '@/core/brand'
import { timeLeft } from '@/core/clock'
import { soloSide } from '@/core/seats'
import { describeEnd } from '@/core/words'
import { usePlay } from '@/stores/game'
import { PLAY_VIEW, useView } from '@/stores/view'
import { Action, Quiet } from '@/ui/controls'
import { GameMenu } from '@/ui/GameMenu'
import { Hud } from '@/ui/Hud'
import { PieceIcon } from '@/ui/icons'
import { Promotion } from '@/ui/Promotion'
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
      {showEnd ? <Ending rematch={rematch} look={look} /> : <Hud onMenu={() => setMenu(true)} />}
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
  const state = usePlay((s) => s.state), go = useNavigate(), [title, line] = describeEnd(state), { result } = state
  const side = result && result.kind !== 'draw' ? [result.winner] : (['w', 'b'] as const)
  const rule = 'h-px w-[min(16vw,11rem)] animate-[unroll_.9s_.25s_ease-out_both]'
  return (
    <section aria-labelledby="ending" className="absolute inset-0 px-6 pt-4 text-center bg-[radial-gradient(ellipse_75%_60%_at_50%_18%,rgb(11_11_13/.72),rgb(11_11_13/.5)_35%,rgb(11_11_13/.16)_72%,transparent)]">
      <div className="flex h-[56%] flex-col items-center justify-center">
        <div aria-hidden className="mb-5 flex items-center gap-6 short:hidden">
          <span className={`${rule} origin-right bg-[linear-gradient(to_left,var(--color-gold),transparent)]`} />
          <span className="arrive flex gap-2">{side.map((s) => <PieceIcon key={s} kind="k" side={s} className="h-14 w-9" />)}</span>
          <span className={`${rule} origin-left bg-[linear-gradient(to_right,var(--color-gold),transparent)]`} />
        </div>
        <h2 id="ending" className="herald lifted animate-[herald_1.1s_cubic-bezier(.2,.8,.2,1)_both] text-[clamp(1.9rem,min(7.4vw,13vh),6.2rem)] leading-none motion-reduce:animate-none">{title}</h2>
        <p className="lifted arrive mt-5 text-xl text-ivory/85 short:mt-1 short:text-base">{line}</p>
        <div className="arrive pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-3 short:mt-2">
          <Action onClick={rematch}>Rematch</Action>
          <Quiet onClick={look}>See the board</Quiet>
          {state.moves.length > 0 && <Quiet onClick={() => go(`/history/${state.id}`)}>Replay</Quiet>}
          <Quiet onClick={() => go('/play')}>Main menu</Quiet>
        </div>
      </div>
    </section>
  )
}
