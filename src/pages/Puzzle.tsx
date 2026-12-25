import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { dayOf, hardness, judge, partsOf, puzzleGame, puzzleOf, solverOf, type Puzzle as Task } from '@/core/puzzle'
import { SIDE } from '@/core/words'
import { usePlay } from '@/stores/game'
import { useSolved } from '@/stores/puzzle'
import { useView } from '@/stores/view'
import { Action, Back } from '@/ui/controls'
import { Controls } from '@/ui/Hud'
import { Promotion } from '@/ui/Promotion'
import { shown } from './shown'
import { useBoardKeys } from './useBoardKeys'

/* One puzzle a day, the same for everyone, chosen by the date. */
export function Puzzle() {
  const [day] = useState(() => dayOf(new Date()) + (import.meta.env.DEV ? +(new URLSearchParams(location.search).get('ahead') ?? 0) : 0))
  const [task, setTask] = useState<Task | null>(null), [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    import('@/data/puzzles.json').then((m) => setTask(puzzleOf(day, m.default as Task[])), () => setFailed(true))
  }, [day])
  useEffect(load, [load])
  if (failed) {
    return (
      <main className="absolute inset-0 grid place-items-center bg-obsidian/45"><Back to="/play" />
        <div role="alert" className="smoked px-10 py-8 text-center text-lg"><p>The puzzle could not be loaded. Check your connection.</p><button type="button" onClick={load} className="mt-4 min-h-11 rounded-xl border border-gold/60 px-5 hover:border-gold">Try again</button></div>
      </main>
    )
  }
  return task && <Board key={task.id} task={task} day={day} />
}

function Board({ task, day }: { task: Task; day: number }) {
  const me = solverOf(task), state = usePlay((s) => s.state), mine = usePlay((s) => s.mode === 'puzzle'), spoken = usePlay((s) => s.spoken), ready = useView((s) => s.ready)
  const { last, row, solve } = useSolved(), [before] = useState(last === day)
  const [missed, setMissed] = useState(false), [answering, setAnswering] = useState(false), hints = useRef(0), seen = useRef(false), go = useNavigate()
  const stage = mine ? judge(task, state) : 'reply', ply = state.moves.length

  useEffect(() => {
    const view = useView.getState()
    usePlay.getState().open(puzzleGame(task), 'puzzle'); view.face(me); view.show('seat')
    return () => usePlay.getState().leave()
  }, [task, me])

  useEffect(() => {
    if (!mine || !ready) return
    const stop = new AbortController(), { open, submit } = usePlay.getState()
    const later = (breath: number, act: () => void) => { void shown(ply, breath, stop.signal).then(() => { if (!stop.signal.aborted) act() }) }
    const play = () => { const { id, turn } = usePlay.getState().state; submit({ v: 1, gameId: id, ply, by: turn, ...partsOf(task.moves.split(' ')[ply]), sentAt: Date.now() }) }
    hints.current = 0
    if (stage === 'reply') later(ply ? 420 : 900, play)
    else if (stage === 'yours' && answering) later(500, play)
    else if (stage === 'wrong') { setMissed(true); later(550, () => open(puzzleGame(task, ply - 1), 'puzzle')) }
    else if (stage === 'solved' && !seen.current) solve(day)
    if (stage === 'reply' && ply) setMissed(false)
    return () => stop.abort()
  }, [mine, ready, stage, ply, answering, task, day, solve])

  // the first press shows which piece, the second where it goes
  function hint() {
    const { from, to } = partsOf(task.moves.split(' ')[ply])
    usePlay.getState().point(++hints.current > 1 ? { from, to } : { from })
  }
  function restart() { setMissed(false); setAnswering(false); usePlay.getState().open(puzzleGame(task), 'puzzle') }
  useBoardKeys(useCallback(() => go('/play'), [go]))

  const solved = stage === 'solved', date = new Date(day * 86_400_000).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const line = solved ? (answering ? 'Now try it yourself' : row > 1 && last === day ? `${row} days in a row` : 'Well done') : missed ? 'Not that one. Try again' : answering ? 'Watch the answer' : before && !ply ? 'You have solved this one. Play it again if you like' : `You are ${SIDE[me]}. Find the best move`
  const button = 'min-h-11 rounded-xl border border-ivory/20 bg-obsidian/45 px-5 text-ivory/90 backdrop-blur-md transition-colors hover:border-ivory/50 hover:text-ivory disabled:opacity-45'
  return (
    <main className="pointer-events-none absolute inset-0">
      <div className="pointer-events-auto"><Back to="/play">Main menu</Back></div>
      <header className="lifted absolute left-6 tall:top-15 wide:top-20 wide:left-10 short:top-12">
        <h1 className="font-title text-2xl leading-tight">Daily Puzzle</h1>
        <p className="text-sm text-ivory/70">{date}<span className="wide:block"><span className="wide:hidden"> · </span>{hardness(task.rating)}</span></p>
      </header>
      <div className="lifted"><Controls home="seat" /></div>
      <section aria-label="Puzzle" className="lifted absolute tall:inset-x-6 tall:bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+4rem)] wide:bottom-8 wide:left-10 wide:w-52 short:bottom-3">
        {solved && <h2 className="font-title text-4xl short:text-2xl">{answering ? 'Answer' : 'Solved'}</h2>}
        <p aria-live="polite" className={`text-lg leading-snug ${missed && !solved ? 'text-[#f0894e]' : ''}`}>{line}</p>
        {solved && <p className="text-sm text-ivory/70 short:hidden">A new puzzle comes at midnight</p>}
        <div className="pointer-events-auto mt-3 flex gap-2.5">
          {solved ? <><Action onClick={() => go('/play')} className="px-6 wide:hidden">Main menu</Action><button type="button" onClick={restart} className={button}>Play it again</button></>
            : <><button type="button" disabled={stage !== 'yours' || answering} onClick={hint} className={button}>Hint</button><button type="button" disabled={answering} onClick={() => { usePlay.getState().cancel(); seen.current = true; setAnswering(true) }} className={button}>Answer</button></>}
        </div>
      </section>
      <Promotion />
      <p className="sr-only" aria-live="polite">{spoken}</p>
    </main>
  )
}
