import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { describeLimit } from '@/core/clock'
import type { Kind, Level, Limit, Side } from '@/core/types'
import { LEVEL } from '@/core/words'
import { prepare } from '@/engine/engine'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { Action, Back, Slider, Tiles } from '@/ui/controls'
import { PieceIcon } from '@/ui/icons'
import { ThemeChoice } from '@/ui/ThemeChoice'

type Preset = 'untimed' | 'blitz' | 'rapid' | 'custom'
const face = (text: string) => <span className="text-[1.7rem] leading-none font-light tracking-tight tabular-nums">{text}</span>
const PRESETS = [{ id: 'untimed' as Preset, text: 'Untimed', face: face('∞') }, { id: 'blitz' as Preset, text: 'Blitz', face: face('5') }, { id: 'rapid' as Preset, text: 'Rapid', face: face('10') }, { id: 'custom' as Preset, text: 'Custom', face: face('+') }]
const MINUTES = [1, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30, 45, 60, 90, 120, 150, 180], SECONDS = [0, 1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60]
const presetOf = (l: Limit | null): Preset => (!l ? 'untimed' : l.add ? 'custom' : l.minutes === 5 ? 'blitz' : l.minutes === 10 ? 'rapid' : 'custom')
const nearest = (list: number[], n: number) => list.reduce((best, v, i) => (Math.abs(v - n) < Math.abs(list[best] - n) ? i : best), 0)

const LEVELS = ([['easy', 'p'], ['medium', 'n'], ['hard', 'q']] as [Level, Kind][]).map(([id, kind]) => ({ id, text: LEVEL[id], face: <PieceIcon kind={kind} side="w" className="h-9 w-6 short:h-6" /> }))
const king = (side: Side) => <PieceIcon kind="k" side={side} className="h-9 w-6 short:h-6" />
const SIDES = [{ id: 'w' as Side | 'any', text: 'White', face: king('w') }, { id: 'b' as Side | 'any', text: 'Black', face: king('b') }, { id: 'any' as Side | 'any', text: 'Either', face: <span className="flex -space-x-2">{king('w')}{king('b')}</span> }]
const HINT: Record<Level, string> = { easy: 'For learning. It makes real mistakes', medium: 'For casual players', hard: 'Strong. It rarely makes mistakes' }

export function Setup({ computer = false }: { computer?: boolean }) {
  const { limit: last, level, playAs, set } = useSettings(), go = useNavigate()
  const [preset, setPreset] = useState(() => presetOf(last))
  const [minutes, setMinutes] = useState(() => nearest(MINUTES, last?.minutes ?? 15)), [add, setAdd] = useState(() => nearest(SECONDS, last ? last.add : 10))
  useEffect(() => {
    useView.getState().show('setup')
    if (computer) prepare().catch(() => {})         // the engine loads while the player chooses. If it fails, the game asks again
  }, [computer])
  const limit = { untimed: null, blitz: { minutes: 5, add: 0 }, rapid: { minutes: 10, add: 0 }, custom: { minutes: MINUTES[minutes], add: SECONDS[add] } }[preset]

  function begin() {
    const { leave, start } = usePlay.getState()
    leave()                              // an unfinished game stays in History
    set({ limit })
    const me = playAs === 'any' ? (Math.random() < .5 ? 'w' : 'b') : playAs
    start(undefined, limit, computer ? { w: me === 'w' ? 'human' : level, b: me === 'b' ? 'human' : level } : undefined)
    go('/play/game', { replace: true })
  }
  return (
    <main className="absolute inset-0">
      <Back to="/play" />
      <section aria-labelledby="setup" className="smoked arrive absolute flex flex-col overflow-y-auto px-6 py-7 text-lg wide:top-1/2 wide:right-10 wide:max-h-[calc(100dvh-2.5rem)] wide:w-[min(31rem,46vw)] wide:-translate-y-1/2 wide:px-9 wide:py-8 tall:inset-x-4 tall:bottom-[max(1rem,env(safe-area-inset-bottom))] sm:tall:inset-x-16 tall:max-h-[calc(100dvh-5.5rem)] short:py-4">
        <h1 id="setup" className="font-title text-[2.6rem] leading-none short:text-3xl">{computer ? 'Play computer' : 'Two players'}</h1>
        {computer && (
          <>
            <Part name="Difficulty">
              <Tiles label="Difficulty" value={level} options={LEVELS} change={(l) => set({ level: l })} />
              <p className="mt-2 text-base text-ivory/65" aria-live="polite">{HINT[level]}</p>
            </Part>
            <Part name="Play as"><Tiles label="Play as" value={playAs} options={SIDES} change={(s) => set({ playAs: s })} /></Part>
          </>
        )}
        <Part name="Clock">
          <Tiles label="Clock" value={preset} options={PRESETS} change={setPreset} />
          {preset === 'custom' && (
            <div className="mt-2">
              <div className="flex items-center gap-4"><span className="w-28 whitespace-nowrap">Minutes</span><Slider label="Minutes each" value={minutes} max={MINUTES.length - 1} step={1} shown={`${MINUTES[minutes]}`} change={setMinutes} /></div>
              <div className="flex items-center gap-4"><span className="w-28 whitespace-nowrap">Added a move</span><Slider label="Seconds added a move" value={add} max={SECONDS.length - 1} step={1} shown={`${SECONDS[add]}`} change={setAdd} /></div>
            </div>
          )}
          <p className="mt-2 min-h-6 text-base text-ivory/65" aria-live="polite">{describeLimit(limit)}</p>
        </Part>
        <Part name="Theme"><ThemeChoice /></Part>
        <div className="sticky bottom-0 z-10 mt-6 shadow-[0_14px_0_14px_rgb(20_23_29/.94),0_0_22px_16px_rgb(20_23_29/.9)] short:mt-3"><Action onClick={begin} className="w-full">Begin</Action></div>
      </section>
    </main>
  )
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  return <div className="mt-5 short:mt-3"><h2 className="mb-1.5 text-base text-ivory/65 short:mb-1">{name}</h2>{children}</div>
}
