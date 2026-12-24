import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { gameFrom, type GameRecord } from '@/core/record'
import { chanceOf, describeScore, sanOf, showScore, statesOf, verdictOn, type Mark, type Verdict } from '@/core/replay'
import { soloSide } from '@/core/seats'
import type { GameState } from '@/core/types'
import { describeGame } from '@/core/words'
import { prepare } from '@/engine/engine'
import { dropGame, readGame } from '@/storage/history'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { Back } from '@/ui/controls'
import { Controls, MoveList } from '@/ui/Hud'
import { FirstIcon, LastIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon } from '@/ui/icons'
import { when } from './History'
import { shown } from './shown'
import { useAnalysis } from './useAnalysis'

const SAY: Record<Verdict, string> = { best: 'the best move', fine: 'a good move', inexact: 'not the best', mistake: 'a mistake', blunder: 'a big mistake' }

/* One saved game, step by step, with a camera that can go anywhere. */
export function Replay() {
  const { id = '' } = useParams(), [found, setFound] = useState<{ record: GameRecord; states: GameState[] } | null | 'none'>(null)
  useEffect(() => {
    let live = true
    readGame(id).catch(() => undefined).then((record) => {
      const states = record && statesOf(record)
      if (live) setFound(states ? { record, states } : 'none')
    })
    return () => { live = false }
  }, [id])
  if (found === 'none') {
    return <main className="absolute inset-0 grid place-items-center bg-obsidian/45"><Back to="/history" /><p className="smoked px-10 py-8 text-lg">This game is no longer here.</p></main>
  }
  return found && <Film key={id} {...found} />
}

function Film({ record, states }: { record: GameRecord; states: GameState[] }) {
  const end = states.length - 1, final = states[end], go = useNavigate()
  const [at, setAt] = useState(final.result ? 0 : end), [playing, setPlaying] = useState(false), [asked, setAsked] = useState(false), [sure, setSure] = useState(false)
  const { marks, again } = useAnalysis(states, at, asked)
  const ready = useView((s) => s.ready)
  const [who, how] = useMemo(() => describeGame(final), [final])

  useEffect(() => {
    const view = useView.getState()
    view.face(soloSide(final.seats) ?? 'w'); view.show('replay'); useView.setState({ free: true })
    return () => { useView.setState({ free: false }); usePlay.getState().leave() }
  }, [final])
  useEffect(() => usePlay.getState().show(states[at]), [states, at])

  // the best move from here, drawn on the board
  const best = asked ? marks[at]?.best : undefined
  useEffect(() => {
    if (!best || playing) return
    usePlay.getState().point({ from: best.slice(0, 2) as never, to: best.slice(2, 4) as never })
    return () => usePlay.getState().point(null)
  }, [best, at, playing])

  // playing by itself: the next move comes once this one has been seen
  useEffect(() => {
    if (!playing || !ready) return
    if (at >= end) { setPlaying(false); return }
    const stop = new AbortController()
    void shown(at, at ? 620 : 900, stop.signal).then(() => { if (!stop.signal.aborted) setAt(at + 1) })
    return () => stop.abort()
  }, [playing, at, end, ready])

  const step = useCallback((to: number) => { setPlaying(false); setAt(Math.max(0, Math.min(end, to))) }, [end])
  const play = useCallback(() => { setPlaying((p) => !p); setAt((n) => (n >= end ? 0 : n)) }, [end])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t instanceof HTMLInputElement || (t.closest('button,a,[popover]') && (e.key === ' ' || e.key === 'Enter'))) return
      if (e.key === 'ArrowLeft') step(at - 1)
      else if (e.key === 'ArrowRight') step(at + 1)
      else if (e.key === 'Home') step(0)
      else if (e.key === 'End') step(end)
      else if (e.key === ' ') play()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [at, end, step, play])

  function resume() {
    const { leave, open } = usePlay.getState()
    leave()
    if (usePlay.getState().state.id !== record.id) { const game = gameFrom(record); if (game) open(game, 'game') }
    go('/play/game')
  }
  async function remove() {
    if (!sure) { setSure(true); return }
    const { leave, start } = usePlay.getState()
    leave()
    if (usePlay.getState().state.id === record.id) start()         // it was also the game on the board
    await dropGame(record.id)
    go('/history', { replace: true })
  }
  const button = 'min-h-11 border-b border-gold/60 px-0.5 transition-colors hover:border-gold'
  return (
    <main className="pointer-events-none absolute inset-0">
      <div className="pointer-events-auto"><Back to="/history">History</Back></div>
      <header className="lifted absolute left-6 tall:top-15 wide:top-20 wide:left-10 short:top-12">
        <h1 className="font-title text-2xl leading-tight">{who}</h1>
        <p className="text-ivory/80">{how}</p>
        <p className="text-sm text-ivory/65 short:hidden">{when(record.savedAt)}</p>
        <div className="pointer-events-auto mt-2 flex gap-6 wide:flex-col wide:items-start wide:gap-1 short:mt-0 short:flex-row short:gap-5">
          {!final.result && <button type="button" onClick={resume} className={button}>Resume</button>}
          <button type="button" aria-pressed={asked} onClick={() => { setAsked(!asked); if (!asked) prepare().catch(() => {}) }} className={button}>{asked ? 'Hide analysis' : 'Analyse'}</button>
          <button type="button" onClick={remove} onBlur={() => setSure(false)} className={`${button} text-ivory/75`}>{sure ? 'Yes, remove it' : 'Remove'}</button>
        </div>
      </header>
      <div className="lifted"><Controls home="replay" free /><MoveList moves={final.moves} at={at} pick={step} /></div>

      <section aria-label="Replay" className="smoked pointer-events-auto absolute px-5 pt-3 pb-1 tall:inset-x-4 tall:bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+3.5rem)] wide:bottom-6 wide:left-1/2 wide:w-[min(38rem,52vw)] wide:-translate-x-1/2 short:bottom-2 short:left-4 short:w-61 short:translate-x-0 short:px-2.5 short:pt-1">
        {asked && <Findings states={states} at={at} marks={marks} again={again} />}
        <input
          type="range" aria-label="Move" aria-valuetext={at ? `Move ${Math.ceil(at / 2)}, ${final.moves[at - 1].san}` : 'Start'} min="0" max={end} value={at} onChange={(e) => step(+e.target.value)}
          className="line-slider block h-8 w-full" style={{ '--at': `${(at / Math.max(end, 1)) * 100}%` } as React.CSSProperties}
        />
        <div className="flex justify-center gap-2 short:-mt-1 short:gap-0">
          <Key name="First position" off={!at} press={() => step(0)}><FirstIcon /></Key>
          <Key name="Back one move" off={!at} press={() => step(at - 1)}><PreviousIcon /></Key>
          <Key name={playing ? 'Pause' : 'Play'} press={play}>{playing ? <PauseIcon /> : <PlayIcon />}</Key>
          <Key name="Next move" off={at === end} press={() => step(at + 1)}><NextIcon /></Key>
          <Key name="Last position" off={at === end} press={() => step(end)}><LastIcon /></Key>
        </div>
      </section>
      <p className="sr-only" aria-live="polite">{usePlay((s) => s.spoken)}</p>
    </main>
  )
}

function Key({ name, off, press, children }: { name: string; off?: boolean; press: () => void; children: ReactNode }) {
  return <button type="button" aria-label={name} title={name} disabled={off} onClick={press} className="grid size-11 place-items-center text-ivory/85 transition-colors hover:text-gold disabled:text-ivory/30">{children}</button>
}

/* Who stands better, what the last move was worth, the best move now, and White's chances through the whole game. */
function Findings({ states, at, marks, again }: { states: GameState[]; at: number; marks: (Mark | null)[]; again: (() => void) | null }) {
  const now = marks[at], before = at ? marks[at - 1] : null, last = states[at].moves.at(-1), end = states.length - 1, done = marks.filter(Boolean).length
  const judge = (i: number) => { const a = marks[i - 1], b = marks[i], m = states[i].moves.at(-1); return a && b && m ? verdictOn(a, b, m.by, m.from + m.to + (m.promotion ?? '')) : null }
  const verdict = at ? judge(at) : null, x = (i: number) => (i / Math.max(end, 1)) * 100
  const points = marks.map((m, i) => (m ? `${x(i)},${100 - chanceOf(m.score)}` : null)).filter(Boolean)
  if (again) return <p className="py-2 text-center">The analysis could not start. <button type="button" onClick={again} className="min-h-11 border-b border-gold/60">Try again</button></p>
  return (
    <>
      <div className="min-h-13 short:min-h-0" aria-live="polite">
        <div className="flex items-baseline justify-between gap-3">
          <p>
            <span className="text-xl tabular-nums">{now ? showScore(now.score) : '…'}</span>
            <span className="ml-3 text-ivory/80 tall:ml-2 tall:text-[15px] short:hidden">{now ? describeScore(now.score) : 'Thinking'}</span>
          </p>
          {now?.best && <p className="whitespace-nowrap text-ivory/80">Best<span className="tall:hidden"> now</span> <span className="ml-1 text-gold">{sanOf(states[at].fen, now.best)}</span></p>}
        </div>
        {last && verdict && (
          <p className="text-sm text-ivory/75">
            {last.san} was <span className={verdict === 'mistake' || verdict === 'blunder' ? 'text-[#f0894e]' : ''}>{SAY[verdict]}</span>
            {before?.best && !['best', 'fine'].includes(verdict) && <>. Better was {sanOf(states[at - 1].fen, before.best)}</>}
          </p>
        )}
      </div>
      <div className="relative mx-[5px] mt-1 h-12 border-y border-gold/20 short:h-7" role="img" aria-label="White's chances through the game">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          {points.length > 1 && <polygon points={`0,100 ${points.join(' ')} ${points.at(-1)!.split(',')[0]},100`} fill="rgb(237 230 214 / .22)" />}
          <line x1="0" x2="100" y1="50" y2="50" stroke="rgb(198 161 91 / .35)" vectorEffect="non-scaling-stroke" />
          <polyline points={points.join(' ')} fill="none" stroke="var(--color-ivory)" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
          <line x1={x(at)} x2={x(at)} y1="0" y2="100" stroke="var(--color-gold)" vectorEffect="non-scaling-stroke" />
        </svg>
        {states.map((_, i) => {
          const v = i ? judge(i) : null
          return (v === 'mistake' || v === 'blunder') && <span key={i} className="absolute size-1.5 -translate-1/2 rotate-45 bg-[#f0894e]" style={{ left: `${x(i)}%`, top: `${100 - chanceOf(marks[i]!.score)}%` }} />
        })}
        {done <= end && <span className="absolute top-0.5 right-0 text-xs text-ivory/65 tabular-nums">{Math.round((done / (end + 1)) * 100)}%</span>}
      </div>
    </>
  )
}
