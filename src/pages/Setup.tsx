import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { describeLimit } from '@/core/clock'
import { readCode, showCode } from '@/core/online'
import type { Kind, Level, Limit, Side } from '@/core/types'
import { LEVEL } from '@/core/words'
import { prepare } from '@/engine/engine'
import { createRoom, inGame, leave as leaveRoom, useOnline } from '@/online/online'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { Action, Back, PANEL, Quiet, Slider, Tiles } from '@/ui/controls'
import { PieceIcon } from '@/ui/icons'
import { Connecting, TROUBLE } from './Room'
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

const TITLE = { two: 'Two players', computer: 'Play computer', online: 'Play online' }

export function Setup({ kind = 'two' }: { kind?: keyof typeof TITLE }) {
  const computer = kind === 'computer', online = kind === 'online'
  const { limit: last, level, playAs, set } = useSettings(), go = useNavigate()
  const [preset, setPreset] = useState(() => presetOf(last))
  const [minutes, setMinutes] = useState(() => nearest(MINUTES, last?.minutes ?? 15)), [add, setAdd] = useState(() => nearest(SECONDS, last ? last.add : 10))
  useEffect(() => {
    useView.getState().show('setup')
    if (computer) prepare().catch(() => {})         // the engine loads while the player chooses. If it fails, the game asks again
  }, [computer])
  const limit = { untimed: null, blitz: { minutes: 5, add: 0 }, rapid: { minutes: 10, add: 0 }, custom: { minutes: MINUTES[minutes], add: SECONDS[add] } }[preset]

  const [busy, setBusy] = useState(false), [coded, setCoded] = useState(false), trouble = useOnline((s) => s.trouble), playing = useOnline(inGame)
  useEffect(() => { if (online && !useOnline.getState().room) leaveRoom() }, [online])         // nothing left from an earlier try
  async function invite() {
    set({ limit }); setBusy(true)
    const code = await createRoom(limit, playAs)
    setBusy(false)
    if (code) go(`/online/${showCode(code)}`, { replace: true })
  }

  function begin() {
    const { leave, start } = usePlay.getState()
    leave()                              // an unfinished game stays in History
    set({ limit })
    const me = playAs === 'any' ? (Math.random() < .5 ? 'w' : 'b') : playAs
    start(undefined, limit, computer ? { w: me === 'w' ? 'human' : level, b: me === 'b' ? 'human' : level } : undefined)
    go('/play/game', { replace: true })
  }
  if (coded) return <main className="absolute inset-0"><Back to="/play" /><section className={PANEL}><CodeEntry cancel={() => setCoded(false)} /></section></main>
  return (
    <main className="absolute inset-0">
      <Back to="/play" />
      <section aria-labelledby="setup" className={`${PANEL} flex flex-col`}>
        <div className="flex items-center justify-between gap-2">
          <h1 id="setup" className="font-title text-[2.6rem] leading-none whitespace-nowrap max-sm:text-4xl short:text-3xl">{TITLE[kind]}</h1>
          {online && !busy && <button type="button" onClick={() => setCoded(true)} className="-mr-3 min-h-11 shrink-0 rounded-lg px-3 text-base text-ivory/75 transition-colors hover:text-gold">Have a code?</button>}
        </div>
        {computer && (
          <>
            <Part name="Difficulty">
              <Tiles label="Difficulty" value={level} options={LEVELS} change={(l) => set({ level: l })} />
              <p className="mt-2 text-base text-ivory/65" aria-live="polite">{HINT[level]}</p>
            </Part>
          </>
        )}
        {kind !== 'two' && <Part name="Play as"><Tiles label="Play as" value={playAs} options={SIDES} change={(s) => set({ playAs: s })} /></Part>}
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
        <div className="sticky bottom-0 z-10 mt-6 shadow-[0_14px_0_14px_rgb(20_23_29/.94),0_0_22px_16px_rgb(20_23_29/.9)] short:mt-3">{online ? <Action onClick={() => void invite()} disabled={busy} className="w-full disabled:opacity-70">{busy ? 'Connecting' : 'Create the game'}</Action> : <Action onClick={begin} className="w-full">Begin</Action>}</div>
        {online && !busy && playing && <p className="mt-4 text-center text-base text-ivory/85">You still have a game with a friend. A new one ends it, and your friend wins.</p>}
        {online && busy && <Connecting className="mt-4 text-center text-base text-ivory/75" quiet />}
        {online && !busy && trouble && <p role="alert" className="mt-4 text-center text-base text-ivory/85">{TROUBLE[trouble]}</p>}
      </section>
    </main>
  )
}

/* For a friend who was given the code and not the link. */
function CodeEntry({ cancel }: { cancel: () => void }) {
  const [typed, setTyped] = useState(''), [wrong, setWrong] = useState(false), go = useNavigate()
  function open(e: FormEvent) {
    e.preventDefault()
    const code = readCode(typed)
    if (code) go(`/online/${showCode(code)}`)
    else setWrong(true)
  }
  return (
    <form onSubmit={open}>
      <h1 className="font-title text-[2.6rem] leading-none short:text-3xl"><label htmlFor="code">Enter the code</label></h1>
      <input
        id="code" autoFocus value={typed} onChange={(e) => { setTyped(e.target.value); setWrong(false) }} placeholder="K7QM-4XRD-9TNB" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          aria-invalid={wrong} aria-describedby={wrong ? 'code-wrong' : undefined}
          className="mt-6 min-h-13 w-full rounded-xl border border-ivory/15 bg-obsidian/50 px-4 tracking-wide uppercase short:mt-3 placeholder:text-ivory/30 focus:border-gold focus:outline-none"
        />
      <p id="code-wrong" role="alert" className="mt-2 min-h-6 text-base text-ivory/85">{wrong && 'A code has twelve letters and numbers.'}</p>
      <div className="mt-3 flex gap-3">
        <Action type="submit" className="flex-1">Continue</Action>
        <Quiet onClick={cancel}>Back</Quiet>
      </div>
    </form>
  )
}

function Part({ name, children }: { name: string; children: ReactNode }) {
  return <div className="mt-5 short:mt-3"><h2 className="mb-1.5 text-base text-ivory/65 short:mb-1">{name}</h2>{children}</div>
}
