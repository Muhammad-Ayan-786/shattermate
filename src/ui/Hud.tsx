import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { showTime, timeLeft } from '@/core/clock'
import type { Kind, PlayedMove, Side } from '@/core/types'
import { isComputer, soloSide } from '@/core/seats'
import { LEVEL, nameOf, other, PIECE } from '@/core/words'
import { REACTIONS } from '@/core/online'
import { react, useOnline } from '@/online/online'
import { usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { useView, type ViewName } from '@/stores/view'
import { Switch } from './controls'
import { CameraIcon, CloseIcon, MenuIcon, MovesIcon, PieceIcon, SayIcon, SoundIcon, UndoIcon } from './icons'
import { EffectsSlider, MusicButton, MusicSlider, TrackChoice } from './SoundControls'

const LOW = 20_000

/* Everything laid over a game: who is playing, their clocks and taken pieces, the moves, and three small buttons. */
export function Hud({ onMenu, swing = true, online = false }: { onMenu: () => void; swing?: boolean; online?: boolean }) {
  const near = useView((s) => s.side)
  return (
    <div className="pointer-events-none absolute inset-0">
      <Player side={other(near)} className="top-[max(1rem,env(safe-area-inset-top))] wide:top-7 short:top-3" />
      <Player side={near} className="tall:bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+6.6rem)] wide:bottom-7 short:bottom-3" />
      <Check />
      <Moves />
      <Controls home="seat" swing={swing} onMenu={onMenu}><TakeBack />{online && <Say />}<MovesButton /></Controls>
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
        <div className="mt-2 border-t border-ivory/12 pt-2"><MusicButton /><TrackChoice className="flex-col" /></div>
      </Panel>
      {onMenu && <button type="button" aria-label="Menu" title="Menu" onClick={onMenu} className={BUTTON}><MenuIcon /></button>}
    </div>
  )
}
const BUTTON = 'lifted grid size-12 place-items-center rounded-xl text-ivory/85 transition-colors hover:bg-obsidian/50 hover:text-gold wide:size-11'

const flip = () => { const { moves, set } = useSettings.getState(); set({ moves: !moves }) }
/* Shows or hides the list of moves. So does the M key. */
function MovesButton() {
  const on = useSettings((s) => s.moves)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) flip() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return <button type="button" aria-pressed={on} aria-label="Move list" title={on ? 'Hide the moves (M)' : 'Show the moves (M)'} onClick={flip} className={`${BUTTON} ${on ? 'text-gold!' : ''}`}><MovesIcon /></button>
}

/* Shown only when the player has allowed takebacks, against the computer. */
function TakeBack() {
  const allowed = useSettings((s) => s.takebacks), takeBack = usePlay((s) => s.takeBack)
  const { seats, moves, result } = usePlay((s) => s.state), me = soloSide(seats)
  if (!allowed || !me || !isComputer(seats[other(me)])) return null
  return <button type="button" aria-label="Take back" title="Take back" onClick={takeBack} disabled={!!result || !moves.some((m) => m.by === me)} className={`${BUTTON} disabled:text-ivory/35`}><UndoIcon /></button>
}

/* A plate for each player: their king, their name, their clock and what they have taken. The one to move is lit. */
function Player({ side, className }: { side: Side; className: string }) {
  const turn = usePlay((s) => s.state.turn === side && !s.state.result), timed = usePlay((s) => !!s.state.limit), over = usePlay((s) => !!s.state.result)
  const name = usePlay((s) => nameOf(s.state, side)), seat = usePlay((s) => s.state.seats[side])
  const away = useOnline((s) => seat === 'friend' && s.room?.friend === 'away'), computer = isComputer(seat)
  return (
    <section aria-label={name} className={`smoked absolute flex items-center gap-3.5 py-2.5 pr-5 pl-3 transition-[border-color,box-shadow,opacity] duration-500 tall:inset-x-4 sm:tall:inset-x-16 wide:left-8 wide:min-w-60 short:left-4 short:min-w-44 short:gap-2.5 short:py-1.5 ${turn ? 'border-gold/80! shadow-[0_0_34px_-8px_rgb(198_161_91/.55),0_1px_0_rgb(255_255_255/.07)_inset]!' : 'opacity-80'} ${className}`}>
      <span className={`grid size-12 shrink-0 place-items-center rounded-full border transition-colors duration-500 short:size-9 ${turn ? `border-gold bg-gold/14 ${seat === 'human' ? '' : 'motion-safe:animate-[think_1.6s_ease-in-out_infinite]'}` : 'border-ivory/15 bg-obsidian/40'}`}>
        <PieceIcon kind="k" side={side} className="h-8 w-5 short:h-6 short:w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="flex items-baseline gap-2.5 text-lg leading-none font-medium whitespace-nowrap short:text-base">
          {name}
          <span className={`text-sm font-normal ${turn ? 'text-gold' : 'text-ivory/55'}`}>{away && !over ? 'reconnecting' : turn ? (computer ? 'is thinking' : 'to move') : computer && !over ? LEVEL[seat] : ''}</span>
        </h2>
        <Captured by={side} />
      </div>
      <Said side={side} />
      {timed && <p className={`shrink-0 pl-3 text-[1.7rem] leading-none font-light tabular-nums transition-colors short:text-xl ${turn ? 'text-ivory' : 'text-ivory/70'}`}><Time side={side} /></p>}
    </section>
  )
}

/* What a player just said, beside their plate for three seconds. */
function Said({ side }: { side: Side }) {
  const seat = usePlay((s) => s.state.seats[side]), online = usePlay((s) => s.mode === 'online'), said = useOnline((s) => s.said), [gone, setGone] = useState(0), near = useView((s) => s.side) === side
  const at = said?.at ?? 0
  useEffect(() => { const t = setTimeout(() => setGone(at), Math.max(0, at + 3000 - Date.now())); return () => clearTimeout(t) }, [at])
  if (!online || !said || gone === at || said.by !== (seat === 'friend' ? 'friend' : 'you')) return null
  return <p key={at} role="status" className={`arrive absolute rounded-xl border border-gold/50 bg-obsidian/90 px-4 py-2 text-base whitespace-nowrap text-ivory tall:right-0 ${near ? 'tall:bottom-full tall:mb-2' : 'tall:top-full tall:mt-2'} wide:left-full wide:ml-3`}>{said.say}</p>
}

/* Six things to say to the friend. No typing, so nobody can write anything unkind. */
function Say() {
  const { reactions, set } = useSettings(), on = useOnline((s) => s.line === 'on')
  return (
    <Panel name="Say something" icon={SayIcon}>
      <div className="grid grid-cols-2 gap-2">
        {REACTIONS.map((say) => <button key={say} type="button" disabled={!on} onClick={(e) => { e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover(); void react(say) }} className="min-h-11 rounded-lg border border-ivory/12 bg-ivory/[.03] px-2 text-[15px] text-ivory/85 transition-colors enabled:hover:border-gold/70 enabled:hover:text-ivory disabled:text-ivory/35">{say}</button>)}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-ivory/12 pt-2">Show your friend's words<Switch label="Show what your friend says" on={reactions} change={(on) => set({ reactions: on })} /></div>
    </Panel>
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

const ORDER: Kind[] = ['q', 'r', 'b', 'n', 'p'], WORTH: Record<Kind, number> = { q: 9, r: 5, b: 3, n: 3, p: 1, k: 0 }
function Captured({ by }: { by: Side }) {
  const moves = usePlay((s) => s.state.moves), settled = useView((s) => s.settled), seen = moves.slice(0, settled)
  const taken = seen.filter((m) => m.by === by && m.captured).map((m) => m.captured!.kind)
  const ahead = seen.reduce((n, m) => n + ((m.captured ? WORTH[m.captured.kind] : 0) + (m.promotion ? WORTH[m.promotion] - 1 : 0)) * (m.by === by ? 1 : -1), 0)
  return (
    <div className="mt-1.5 flex h-5 items-center gap-1.5 short:mt-0.5 short:h-4">
      {taken.length > 0 && (
        <div role="img" aria-label={`Took: ${ORDER.filter((k) => taken.includes(k)).map((k) => `${PIECE[k]} ${taken.filter((t) => t === k).length}`).join(', ')}`} className="flex gap-1">
          {ORDER.filter((k) => taken.includes(k)).map((kind) => (
            <span key={kind} className="flex">{taken.filter((t) => t === kind).map((_, i) => <span key={i} className={i ? '-ml-1.5' : ''}><PieceIcon kind={kind} side={other(by)} className="h-5 w-3.5 short:h-4 short:w-3" /></span>)}</span>
          ))}
        </div>
      )}
      {ahead > 0 && <span className="text-sm text-ivory/65 tabular-nums">+{ahead}</span>}
    </div>
  )
}

function Check() {
  const shown = usePlay((s) => !!s.state.check && !s.state.result), arrived = useView((s) => s.settled) >= usePlay((s) => s.state.moves.length)
  return shown && arrived && (
    <p className="pointer-events-none absolute inset-x-0 flex items-center justify-center gap-5 tall:top-[calc(max(1rem,env(safe-area-inset-top))+6.2rem)] wide:top-9 short:top-3">
      <span aria-hidden className="h-px w-16 origin-right animate-[unroll_.6s_ease-out_both] bg-[linear-gradient(to_left,var(--color-ember),transparent)]" />
      <span className="herald lifted animate-[herald_.6s_cubic-bezier(.2,.8,.2,1)_both] text-[1.7rem] leading-none motion-reduce:animate-none short:text-xl">Check</span>
      <span aria-hidden className="h-px w-16 origin-left animate-[unroll_.6s_ease-out_both] bg-[linear-gradient(to_right,var(--color-ember),transparent)]" />
    </p>
  )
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
  const shown = useSettings((s) => s.moves), moves = usePlay((s) => s.state.moves), list = rows(moves), last = list.length - 1, latest = moves.at(-1)?.by
  const tone = (row: number, side: Side) => (row === last && side === latest ? 'text-gold' : '')
  if (!shown || !moves.length) return null
  return (
    <>
      <MoveList moves={moves} at={moves.length} close={flip} />
      <p aria-hidden className="lifted absolute inset-x-4 bottom-[calc(max(.5rem,env(safe-area-inset-bottom))+3.4rem)] flex h-10 items-center justify-center gap-5 overflow-x-clip text-[15px] whitespace-nowrap tabular-nums wide:hidden">
        {list.slice(-3).map(({ white, black }, i, { length }) => {
          const row = last - (length - 1 - i)
          return <span key={row}><span className="text-ivory/60">{row + 1}</span> <span className={tone(row, 'w')}>{white}</span> <span className={tone(row, 'b')}>{black}</span></span>
        })}
      </p>
    </>
  )
}

/* The moves in two columns, for wide screens. The one that led to position `at` is gold. With `pick` each can be pressed. */
/* It steps aside while a panel is open over it. */
export function MoveList({ moves, at, pick, close }: { moves: readonly PlayedMove[]; at: number; pick?: (at: number) => void; close?: () => void }) {
  const list = rows(moves), box = useRef<HTMLOListElement>(null), black = moves[0]?.by === 'b' ? 1 : 0
  useEffect(() => {
    const row = box.current!.children[Math.max(0, Math.ceil((at + black) / 2) - 1)] as HTMLElement | undefined
    if (row) box.current!.scrollTo({ top: row.offsetTop - box.current!.clientHeight / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [at, moves, black])
  const cell = (san: string | undefined, ply: number) => {
    const tone = `rounded-md px-2 text-left transition-colors ${ply === at ? 'bg-gold/20 text-gold' : ''}`
    if (!san || !pick || san === '…') return <span className={san ? tone : ''}>{san}</span>
    return <button type="button" onClick={() => pick(ply)} aria-current={ply === at || undefined} className={`${tone} hover:text-gold`}>{san}</button>
  }
  return (
    <div className={`smoked arrive pointer-events-auto absolute top-24 right-8 flex transition-opacity duration-200 in-[:has(:popover-open)]:opacity-0 max-h-[min(25rem,calc(100dvh-15rem))] w-56 flex-col py-3 pr-1.5 pl-3 [text-shadow:none] tall:hidden short:top-14 short:right-4 short:max-h-[calc(100dvh-4.5rem)] short:w-48 short:py-2 ${list.length ? '' : 'invisible'}`}>
      {close && (
        <div className="flex items-center justify-between pr-1.5 pb-1.5 pl-2 text-sm text-ivory/60 short:hidden">
          Moves<button type="button" aria-label="Hide the moves" onClick={close} className="grid size-7 place-items-center rounded-md transition-colors hover:bg-ivory/8 hover:text-ivory [&_svg]:size-4"><CloseIcon /></button>
        </div>
      )}
      {/* the rows fade out at the edges of the list */}
      <ol ref={box} aria-label="Moves" tabIndex={0} className="relative min-h-0 overflow-y-auto pr-1 text-[15px] tabular-nums [mask-image:linear-gradient(transparent,#000_.6rem,#000_calc(100%-.6rem),transparent)] py-1.5">
        {list.map(({ white, black: reply }, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr_1fr] gap-x-0.5 py-px leading-7"><span className="pl-2 text-ivory/50">{i + 1}</span>{cell(white, i * 2 + 1 - black)}{cell(reply, i * 2 + 2 - black)}</li>
        ))}
      </ol>
    </div>
  )
}

/* A button that opens a small panel. Pressing anywhere else closes it. */
function Panel({ name, icon: Icon, children }: { name: string; icon: ComponentType; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <button type="button" aria-label={name} title={name} popoverTarget={id} className={BUTTON}><Icon /></button>
      <div id={id} popover="auto" aria-label={name} role="dialog" className="smoked pointer-events-auto fixed inset-auto m-0 max-h-[calc(100dvh-5rem)] w-80 overflow-y-auto px-6 py-5 text-ivory [text-shadow:none] wide:top-20 wide:right-8 tall:bottom-16 tall:left-1/2 tall:-translate-x-1/2 short:top-13 short:right-4 short:py-3">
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
      {([[home, 'Reset view'], ...VIEWS] as typeof VIEWS).map(([view, text]) => <button key={view} type="button" onClick={() => show(view)} className="-mx-3 block min-h-11 w-[calc(100%+1.5rem)] rounded-lg px-3 text-left text-ivory/85 transition-colors hover:bg-ivory/8 hover:text-ivory">{text}</button>)}
      {free && <p className="mt-2 border-t border-ivory/12 pt-3 pb-1 text-sm leading-relaxed text-ivory/75"><span className="pointer-coarse:hidden">Drag to look round, scroll to come closer. Fly with W A S D, and E and Q for up and down.</span><span className="hidden pointer-coarse:inline">Drag to look round. Use two fingers to come closer or to fly along.</span></p>}
      {swings && <div className="mt-2 border-t border-ivory/12 pt-2">
        <div className="flex items-center justify-between">Camera swing<Switch label="Camera swing" on={swing} change={(on) => set({ swing: on })} /></div>
        <div className="flex items-center justify-between">Dim between turns<Switch label="Dim between turns" on={dim} disabled={!swing} change={(on) => set({ dim: on })} /></div>
      </div>}
    </>
  )
}
