import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { describeLimit } from '@/core/clock'
import type { Level, Limit, Side } from '@/core/types'
import { LEVEL } from '@/core/words'
import { prepare } from '@/engine/engine'
import { unfinished, usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { Action, Back, Choices, Slider, Steps } from '@/ui/controls'
import { ThemeChoice } from '@/ui/ThemeChoice'

type Preset = 'untimed' | 'blitz' | 'rapid' | 'custom'
const PRESETS: [Preset, string][] = [['untimed', 'Untimed'], ['blitz', 'Blitz'], ['rapid', 'Rapid'], ['custom', 'Custom']]
const MINUTES = [1, 2, 3, 4, 5, 7, 10, 15, 20, 25, 30, 45, 60, 90, 120, 150, 180], SECONDS = [0, 1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60]
const presetOf = (l: Limit | null): Preset => (!l ? 'untimed' : l.add ? 'custom' : l.minutes === 5 ? 'blitz' : l.minutes === 10 ? 'rapid' : 'custom')
const nearest = (list: number[], n: number) => list.reduce((best, v, i) => (Math.abs(v - n) < Math.abs(list[best] - n) ? i : best), 0)

const LEVELS = Object.entries(LEVEL) as [Level, string][]
const SIDES: [Side | 'any', string][] = [['w', 'White'], ['b', 'Black'], ['any', 'Either']]
const HINT: Record<Level, string> = { easy: 'For learning. It makes real mistakes', medium: 'For casual players', hard: 'Strong. It rarely makes mistakes' }

export function Setup({ computer = false }: { computer?: boolean }) {
  const { limit: last, level, playAs, set } = useSettings(), go = useNavigate()
  const [preset, setPreset] = useState(() => presetOf(last))
  const [minutes, setMinutes] = useState(() => nearest(MINUTES, last?.minutes ?? 15)), [add, setAdd] = useState(() => nearest(SECONDS, last ? last.add : 10))
  const [sure, setSure] = useState(false)
  useEffect(() => {
    useView.getState().show('setup')
    if (computer) prepare().catch(() => {})         // the engine loads while the player chooses. If it fails, the game asks again
  }, [computer])
  const limit = { untimed: null, blitz: { minutes: 5, add: 0 }, rapid: { minutes: 10, add: 0 }, custom: { minutes: MINUTES[minutes], add: SECONDS[add] } }[preset]

  function begin() {
    const { state, start } = usePlay.getState()
    if (unfinished(state) && !sure) { setSure(true); return }
    set({ limit })
    const me = playAs === 'any' ? (Math.random() < .5 ? 'w' : 'b') : playAs
    start(undefined, limit, computer ? { w: me === 'w' ? 'human' : level, b: me === 'b' ? 'human' : level } : undefined)
    go('/play/game', { replace: true })
  }
  return (
    <main className="absolute inset-0">
      <Back to="/play" />
      <section aria-labelledby="setup" className="smoked arrive absolute flex flex-col overflow-y-auto px-7 py-7 text-lg wide:top-1/2 wide:right-10 wide:max-h-[calc(100dvh-2.5rem)] wide:w-[min(30rem,46vw)] wide:-translate-y-1/2 wide:px-10 wide:py-9 tall:inset-x-4 tall:bottom-[max(1rem,env(safe-area-inset-bottom))] sm:tall:inset-x-16 tall:max-h-[calc(100dvh-5.5rem)] short:py-4">
        <h1 id="setup" className="border-b border-gold/25 pb-5 font-title text-4xl leading-none sm:text-[2.6rem] short:pb-3 short:text-3xl">{computer ? 'Play Computer' : 'Two Players'}</h1>
        {computer && (
          <>
            <div className="border-b border-gold/25 py-5 short:py-2">
              <h2 className="text-ivory/70">Difficulty</h2>
              <Steps label="Difficulty" value={level} options={LEVELS} change={(l) => set({ level: l })} />
              <p className="mt-1 text-base text-ivory/70" aria-live="polite">{HINT[level]}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-gold/25 py-2 short:py-0">
              <h2 className="text-ivory/70">Play as</h2>
              <Choices label="Play as" value={playAs} options={SIDES} change={(s) => set({ playAs: s })} />
            </div>
          </>
        )}
        <div className="border-b border-gold/25 py-5 short:py-2">
          <h2 className="text-ivory/70">Clock</h2>
          <Choices label="Clock" value={preset} options={PRESETS} change={setPreset} className="mt-1 justify-between gap-x-3" />
          {preset === 'custom' && (
            <div className="mt-1">
              <div className="flex items-center gap-4"><span className="w-28 whitespace-nowrap">Minutes</span><Slider label="Minutes each" value={minutes} max={MINUTES.length - 1} step={1} shown={`${MINUTES[minutes]}`} change={setMinutes} /></div>
              <div className="flex items-center gap-4"><span className="w-28 whitespace-nowrap">Added a move</span><Slider label="Seconds added a move" value={add} max={SECONDS.length - 1} step={1} shown={`${SECONDS[add]}`} change={setAdd} /></div>
            </div>
          )}
          <p className="mt-1 min-h-6 text-base text-ivory/70" aria-live="polite">{describeLimit(limit)}</p>
        </div>
        <div className="border-b border-gold/25 py-5 short:py-2">
          <h2 className="mb-3 text-ivory/70 short:mb-1">Theme</h2>
          <ThemeChoice />
        </div>
        <Action onClick={begin} className="mt-7 w-full short:mt-3">{sure ? 'Begin, and drop the unfinished game' : 'Begin'}</Action>
      </section>
    </main>
  )
}
