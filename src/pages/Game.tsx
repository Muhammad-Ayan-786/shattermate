import { Component, lazy, Suspense, useEffect, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Curtain } from '@/app/Curtain'
import { startSound } from '@/audio/sound'
import { hasWebGL2 } from '@/app/webgl'
import { describe } from '@/core/words'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView, type QualityName } from '@/stores/view'
import { Pick } from '@/ui/Pick'
import { Promotion } from '@/ui/Promotion'
import { Volume } from '@/ui/Volume'
import { useSwing } from './useSwing'

const Scene = lazy(() => import('@/scene/Scene'))
const LEVELS: [QualityName, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

/* Two players on one screen. The bar along the bottom is plain on purpose: the designed HUD comes in phase 4. */
export function Game() {
  const [able] = useState(hasWebGL2)
  const ready = useView((s) => s.ready), spoken = usePlay((s) => s.spoken)
  const handover = useSwing()
  useEffect(startSound, [])
  if (!able) return <Curtain open={false} problem="This browser cannot show 3D graphics. Please update it, or turn on hardware acceleration in its settings." />
  return (
    <main className="relative h-dvh">
      <h1 className="sr-only">Skygambit</h1>
      <Guard>
        <div
          className="absolute inset-0 touch-none" role="application" tabIndex={0} onKeyDown={keys}
          aria-label="Chess board. Arrow keys move the marker, Enter picks up and puts down, Escape cancels."
        >
          <Suspense fallback={null}><Scene /></Suspense>
        </div>
        {/* darker corners, as a lens would give */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgb(5_8_12/.62)_128%)]" />
        {handover > 0 && <div key={handover} className="pointer-events-none absolute inset-0 animate-[handover_2s_ease-in-out_both] bg-obsidian" />}
        <Status />
        <Bar />
        <Promotion />
        <p className="sr-only" aria-live="polite">{spoken}</p>
        <Curtain open={ready} />
      </Guard>
    </main>
  )
}

function keys(e: KeyboardEvent) {
  const { step, press, cancel } = usePlay.getState()
  if (STEPS[e.key]) step(...STEPS[e.key])
  else if (e.key === 'Enter' || e.key === ' ') press()
  else if (e.key === 'Escape') cancel()
  else return
  e.preventDefault()
}

function Status() {
  const state = usePlay((s) => s.state)
  return (
    <p className={`lifted pointer-events-none absolute inset-x-0 top-0 px-6 pt-[max(1.25rem,env(safe-area-inset-top))] text-center ${state.result ? 'font-title text-3xl' : 'text-lg'}`}>
      {describe(state)}
    </p>
  )
}

function Bar() {
  const { quality, speed, show, setQuality } = useView(), { swing, dim, set } = useSettings()
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-10 px-6 pb-[max(.75rem,env(safe-area-inset-bottom))] text-[15px] sm:px-10">
      {/* on a phone held sideways the controls stand at the sides, clear of the board */}
      <div className="flex flex-wrap gap-x-6 [@media(max-height:480px)]:flex-col [@media(max-height:480px)]:items-start">
        <NewGame />
        <Pick onClick={() => show('seat')}>Reset view</Pick>
        <Pick on={swing} onClick={() => set({ swing: !swing })}>Swing</Pick>
        <Pick on={dim} disabled={!swing} className="disabled:opacity-40" onClick={() => set({ dim: !dim })}>Dim</Pick>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 sm:gap-x-6 [@media(max-height:480px)]:flex-col [@media(max-height:480px)]:items-end" role="group" aria-label="Quality and sound">
        {LEVELS.map(([name, label]) => <Pick key={name} on={quality === name} onClick={() => setQuality(name)}>{label}</Pick>)}
        <Volume />
        {speed && <span className="lifted w-14 text-right tabular-nums">{speed.fps} fps</span>}
      </div>
    </div>
  )
}

/* Starting over loses the game in progress, so it asks for a second press. */
function NewGame() {
  const state = usePlay((s) => s.state), start = usePlay((s) => s.start)
  const [sure, setSure] = useState(false)
  useEffect(() => { setSure(false) }, [state])
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 3500)
    return () => clearTimeout(t)
  }, [sure])
  return (
    <Pick className="min-w-[5.6rem] text-left" onClick={() => (state.moves.length && !state.result && !sure ? setSure(true) : start())}>
      {sure ? 'Start over?' : 'New game'}
    </Pick>
  )
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { console.error(error) }
  render() {
    return this.state.failed ? <Curtain open={false} problem="The scene could not be loaded. Check your connection and reload the page." /> : this.props.children
  }
}
