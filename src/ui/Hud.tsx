import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { showTime, timeLeft } from '@/core/clock'
import type { Kind, PlayedMove, Side } from '@/core/types'
import { soloSide } from '@/core/seats'
import { LEVEL, nameOf, other, PIECE } from '@/core/words'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView, type ViewName } from '@/stores/view'
import { Switch } from './controls'
import { CameraIcon, MenuIcon, PieceIcon, SoundIcon, UndoIcon } from './icons'
import { EffectsSlider, MusicButton, MusicSlider, TrackChoice } from './SoundControls'

const LOW = 20_000

/* Everything laid over a game: who is playing, their clocks and taken pieces, the moves, and three small buttons. */
export function Hud({ onMenu }: { onMenu: () => void }) {
  const near = useView((s) => s.side)
  return (
    <div className="lifted pointer-events-none absolute inset-0">
      <Player side={other(near)} className="top-[max(1.5rem,env(safe-area-inset-top))] wide:top-8 short:top-3" />
      <Player side={near} near className="tall:bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+6.4rem)] wide:bottom-8 short:bottom-3" />
      <Check />
      <Moves />
      <Controls home="seat" swing onMenu={onMenu}><TakeBack /></Controls>
    </div>
  )
}

/* The small buttons in the corner. `home` is the view the camera goes back to. */
export function Controls({ home, swing = false, free = false, onMenu, children }: { home: ViewName; swing?: boolean; free?: boolean; onMenu?: () => void; children?: ReactNode }) {
  return (
    <div role="group" aria-label="Controls" className="pointer-events-auto absolute flex tall:inset-x-6 tall:bottom-[max(.5rem,env(safe-area-inset-bottom))] tall:justify-around wide:top-6 wide:right-8 wide:gap-1 short:top-1 short:right-4">
      {children}
      <Panel name="Camera" icon={CameraIcon}><CameraPanel home={home} swing={swing} free={free} /></Panel>
      <Panel name="Sound" icon={SoundIcon}>
        <div className="flex items-center gap-4"><span className="w-14">Effects</span><EffectsSlider /></div>
        <div className="flex items-center gap-4"><span className="w-14">Music</span><MusicSlider /></div>
        <div className="mt-2 border-t border-gold/25 pt-2"><MusicButton /><TrackChoice className="flex-col" /></div>
      </Panel>
      {onMenu && <button type="button" aria-label="Menu" title="Menu" onClick={onMenu} className={BUTTON}><MenuIcon /></button>}
    </div>
  )
}
const BUTTON = 'grid size-12 place-items-center text-ivory/85 transition-colors hover:text-gold wide:size-11'

/* Shown only when the player has allowed takebacks, against the computer. */
function TakeBack() {
  const allowed = useSettings((s) => s.takebacks), takeBack = usePlay((s) => s.takeBack)
  const { seats, moves, result } = usePlay((s) => s.state), me = soloSide(seats)
  if (!allowed || !me) return null
  return <button type="button" aria-label="Take back" title="Take back" onClick={takeBack} disabled={!!result || !moves.some((m) => m.by === me)} className={`${BUTTON} disabled:text-ivory/35`}><UndoIcon /></button>
}

function Player({ side, near = false, className }: { side: Side; near?: boolean; className: string }) {
  const turn = usePlay((s) => s.state.turn === side && !s.state.result), timed = usePlay((s) => !!s.state.limit)
  const name = usePlay((s) => nameOf(s.state, side)), seat = usePlay((s) => s.state.seats[side])
  const line = `border-b pb-1.5 transition-colors ${turn ? `border-gold ${seat === 'human' ? '' : 'motion-safe:animate-[think_1.6s_ease-in-out_infinite]'}` : 'border-transparent'}`
  return (
    <section aria-label={name} className={`absolute left-6 flex wide:left-10 wide:flex-col wide:items-start tall:right-6 tall:items-start tall:justify-between ${className}`}>
      <div>
        <h2 className={`font-title text-2xl leading-none ${timed ? '' : line}`}>{name}{seat !== 'human' && <span className="ml-2.5 font-control text-sm text-ivory/70">{LEVEL[seat]}</span>}</h2>
        {/* on wide screens the clock stands between the name and the taken pieces */}
        <div className="wide:hidden"><Captured by={side} /></div>
      </div>
      {timed && <p className={`leading-none tabular-nums wide:mt-2 ${near ? 'text-[1.75rem]' : 'text-[1.4rem]'} ${line}`}><Time side={side} /></p>}
      <div className="tall:hidden"><Captured by={side} /></div>
    </section>
  )
}

function Time({ side }: { side: Side }) {
  const state = usePlay((s) => s.state), [, tick] = useState(0), running = state.since !== null && state.turn === side
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => tick((n) => n + 1), 100)
    return () => clearInterval(t)
  }, [running])
  const left = timeLeft(state, side, Date.now())
  return <span role="timer" className={left < LOW ? 'text-[#f0894e]' : ''}>{showTime(left)}</span>
}

const ORDER: Kind[] = ['q', 'r', 'b', 'n', 'p']
function Captured({ by }: { by: Side }) {
  const moves = usePlay((s) => s.state.moves), settled = useView((s) => s.settled)
  const taken = moves.slice(0, settled).filter((m) => m.by === by && m.captured).map((m) => m.captured!.kind)
  if (!taken.length) return <div className="mt-2 h-6 short:mt-1" />
  return (
    <div role="img" aria-label={`Took: ${ORDER.filter((k) => taken.includes(k)).map((k) => `${PIECE[k]} ${taken.filter((t) => t === k).length}`).join(', ')}`} className="mt-2 flex h-6 gap-1.5 short:mt-1">
      {ORDER.filter((k) => taken.includes(k)).map((kind) => (
        <span key={kind} className="flex">{taken.filter((t) => t === kind).map((_, i) => <span key={i} className={i ? '-ml-1.5' : ''}><PieceIcon kind={kind} side={other(by)} /></span>)}</span>
      ))}
    </div>
  )
}

function Check() {
  const shown = usePlay((s) => !!s.state.check && !s.state.result), arrived = useView((s) => s.settled) >= usePlay((s) => s.state.moves.length)
  return shown && arrived && <p className="arrive absolute inset-x-0 top-24 text-center font-title text-3xl wide:top-6 short:top-2 short:text-2xl">Check</p>
}

/* Rows of a white and a black move. A game can also begin with Black. */
function rows(moves: readonly PlayedMove[]) {
  const all: { white?: string; black?: string }[] = []
  for (const { by, san } of moves) {
    if (by === 'w' || !all.length) all.push(by === 'w' ? { white: san } : { white: '…', black: san })
    else all.at(-1)!.black = san
  }
  return all
}
function Moves() {
  const moves = usePlay((s) => s.state.moves), list = rows(moves), last = list.length - 1, latest = moves.at(-1)?.by
  const tone = (row: number, side: Side) => (row === last && side === latest ? 'text-gold' : '')
  return (
    <>
      <MoveList moves={moves} at={moves.length} />
      <p aria-hidden className="absolute inset-x-6 bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+3.4rem)] flex h-10 items-center justify-center gap-4 overflow-hidden border-y border-gold/50 text-sm whitespace-nowrap tabular-nums wide:hidden">
        {list.slice(-3).map(({ white, black }, i, { length }) => {
          const row = last - (length - 1 - i)
          return <span key={row}><span className="text-ivory/60">{row + 1}</span> <span className={tone(row, 'w')}>{white}</span> <span className={tone(row, 'b')}>{black}</span></span>
        })}
      </p>
    </>
  )
}

/* The moves in two columns, for wide screens. The one that led to position `at` is gold. With `pick` each can be pressed. */
export function MoveList({ moves, at, pick }: { moves: readonly PlayedMove[]; at: number; pick?: (at: number) => void }) {
  const list = rows(moves), box = useRef<HTMLOListElement>(null), black = moves[0]?.by === 'b' ? 1 : 0
  useEffect(() => {
    const row = box.current!.children[Math.max(0, Math.ceil((at + black) / 2) - 1)] as HTMLElement | undefined
    if (row) box.current!.scrollTop = row.offsetTop - box.current!.clientHeight / 2
  }, [at, moves, black])
  const cell = (san: string | undefined, ply: number) => {
    const tone = ply === at ? 'text-gold' : ''
    if (!san || !pick || san === '…') return <span className={tone}>{san}</span>
    return <button type="button" onClick={() => pick(ply)} aria-current={ply === at || undefined} className={`text-left transition-colors hover:text-gold ${tone}`}>{san}</button>
  }
  return (
    <ol
      ref={box} aria-label="Moves" tabIndex={0}
      className={`smoked pointer-events-auto absolute top-24 right-8 max-h-[min(24rem,calc(100dvh-14rem))] w-48 overflow-y-auto px-4 py-3 text-[15px] tabular-nums [scrollbar-width:thin] tall:hidden short:top-14 short:right-4 short:max-h-[calc(100dvh-4.5rem)] short:w-40 short:px-3 short:py-2 ${list.length ? '' : 'invisible'}`}
    >
      {list.map(({ white, black: reply }, i) => (
        <li key={i} className="grid grid-cols-[1.9rem_1fr_1fr] leading-7"><span className="text-ivory/60">{i + 1}.</span>{cell(white, i * 2 + 1 - black)}{cell(reply, i * 2 + 2 - black)}</li>
      ))}
    </ol>
  )
}

/* A button that opens a small panel. Pressing anywhere else closes it. */
function Panel({ name, icon: Icon, children }: { name: string; icon: ComponentType; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <button type="button" aria-label={name} title={name} popoverTarget={id} className={BUTTON}><Icon /></button>
      <div id={id} popover="auto" aria-label={name} role="dialog" className="smoked pointer-events-auto fixed inset-auto m-0 max-h-[calc(100dvh-5rem)] w-76 overflow-y-auto px-7 py-5 text-ivory [text-shadow:none] wide:top-20 wide:right-8 tall:bottom-16 tall:left-1/2 tall:-translate-x-1/2 short:top-13 short:right-4 short:py-3">
        {children}
      </div>
    </>
  )
}

const VIEWS: [ViewName, string][] = [['above', 'From above'], ['low', 'Low angle'], ['close', 'Close up']]
function CameraPanel({ home, swing: swings, free }: { home: ViewName; swing: boolean; free: boolean }) {
  const show = useView((s) => s.show), { swing, dim, set } = useSettings()
  return (
    <>
      {([[home, 'Reset view'], ...VIEWS] as typeof VIEWS).map(([view, text]) => <button key={view} type="button" onClick={() => show(view)} className="block min-h-11 w-full text-left text-ivory/80 transition-colors hover:text-ivory">{text}</button>)}
      {free && <p className="mt-2 border-t border-gold/25 pt-3 pb-1 text-sm leading-relaxed text-ivory/75"><span className="pointer-coarse:hidden">Drag to look round, scroll to come closer. Fly with W A S D, and E and Q for up and down.</span><span className="hidden pointer-coarse:inline">Drag to look round. Use two fingers to come closer or to fly along.</span></p>}
      {swings && <div className="mt-2 border-t border-gold/25 pt-2">
        <div className="flex items-center justify-between">Camera swing<Switch label="Camera swing" on={swing} change={(on) => set({ swing: on })} /></div>
        <div className="flex items-center justify-between">Dim between turns<Switch label="Dim between turns" on={dim} disabled={!swing} change={(on) => set({ dim: on })} /></div>
      </div>}
    </>
  )
}
