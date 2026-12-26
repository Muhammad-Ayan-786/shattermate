import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { BRAND } from '@/core/brand'
import { Game } from '@/core/game'
import type { GameState } from '@/core/types'
import { usePlay } from '@/stores/game'
import { useSettings, type ThemeName } from '@/stores/settings'
import { enterWithOpening } from '@/stores/opening'
import { STOPS, tour } from '@/stores/tour'
import { useView } from '@/stores/view'
import { Quiet } from '@/ui/controls'
import { UndoIcon } from '@/ui/icons'
import { Logo } from '@/ui/Logo'

const picture = (name: string) => `${import.meta.env.BASE_URL}images/${name}.webp`
const SKIES: [ThemeName, string][] = [['dusk', 'Dusk'], ['night', 'Night'], ['aurora', 'Aurora'], ['hall', 'Marble Hall']]
const SCENES = ['The two kings', 'Glass', 'Obsidian', 'Capture', 'Four skies', 'Your move'], LAST = SCENES.length - 1
const LEGS = [2600, 2600, 4400, 2300, 2900]                 // how long the camera takes from one scene to the next
const HOLD = [500, 700, 700, 2300, 700, 0]                   // and how long each scene stays at least
const calmed = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/* The kings step out in front of their armies. */
const DUEL = 'rnbq1bnr/pppppp1p/6k1/8/8/6K1/PPPPPP1P/RNBQ1BNR w - - 0 1'
/* A rook takes a rook that nobody guards. The near side of the board is empty, so nothing hides it. */
const POSITION = '3r2k1/p4ppp/1p2b3/4p3/3R4/5BP1/P4P1P/6K1 b - - 0 1'
type Position = 'duel' | 'before' | 'after' | 'start'
function positions(): Record<Position, GameState> {
  const game = new Game('tour-capture', POSITION), before = game.state
  game.play({ v: 1, gameId: 'tour-capture', ply: 0, by: 'b', from: 'd8', to: 'd4', sentAt: 0 })
  return { duel: new Game('tour-duel', DUEL).state, before, after: game.state, start: new Game('tour').state }
}

/* The front page is a film in six scenes. One turn of the wheel, one swipe or one key is one scene, however fast it is made,
   so nobody rushes past what there is to see. */
export function Landing() {
  const go = useNavigate(), ready = useView((s) => s.ready), veiled = useView((s) => s.veiled), box = useRef<HTMLElement>(null), fog = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState(0), [goal, setGoal] = useState(0), [flying, setFlying] = useState(false), [seen, setSeen] = useState(false)      // seen: the later pictures are worth fetching
  const flight = useRef({ from: 0, to: 0, start: 0, time: 1, free: 0, next: -1 }), put = useRef<(p: Position) => void>(() => {})

  const show = useCallback((to: number) => {
    const f = flight.current, now = performance.now()
    if (to < 0 || to > LAST || to === f.to) return
    if (f.start || now < f.free) { f.next = to; return }          // it waits its turn
    let time = 0
    for (let i = Math.min(f.to, to); i < Math.max(f.to, to); i++) time += LEGS[i]
    Object.assign(f, { from: f.to, to, next: -1, start: now, time: calmed() ? 1 : Math.min(time, 5200) })
    setFlying(true); setSeen(true); setGoal(to)
    if (f.from === STOPS.skies && to < STOPS.skies) useView.setState({ place: 'dusk' })
    setTimeout(() => setScene(to), calmed() ? 0 : Math.min(time, 5200) * .62)
  }, [])

  const fly = useRef(show)
  useEffect(() => {
    const all = positions(), { show: lay, leave } = usePlay.getState()
    let on: Position | null = null, frame = 0, last = performance.now()
    put.current = (next) => { if (on !== next) { on = next; lay(all[next]) } }
    const see = (now: number) => {
      frame = requestAnimationFrame(see)
      const f = flight.current, dt = Math.min(.05, (now - last) / 1000); last = now
      if (f.start) {
        const u = Math.min(1, (now - f.start) / f.time), k = u * u * u * (u * (u * 6 - 15) + 10)
        tour.at = f.from + (f.to - f.from) * k; tour.rest = 0
        if (u === 1) { f.start = 0; f.free = now + (calmed() ? 0 : HOLD[f.to]); setFlying(false) }
      } else {
        tour.rest += dt
        if (f.next >= 0 && now >= f.free) { const next = f.next; f.next = -1; fly.current(next) }
      }
      const { at } = tour, { cloud, capture, skies } = STOPS
      // the pieces change places while the camera is inside the cloud, and again behind the large pictures
      if (at < cloud) put.current('duel')
      else if (at < capture - .035) put.current(at > capture - .5 || on !== 'start' ? 'before' : 'start')
      else if (at < skies - .3) put.current('after')
      else if (at >= skies) put.current('start')
      const thick = Math.max(0, 1 - Math.abs(at - cloud) / .17), banks = fog.current
      if (banks) {
        banks.style.opacity = `${Math.min(1, thick * 1.7)}`
        for (let i = 0; i < banks.children.length; i++) (banks.children[i] as HTMLElement).style.transform = `scale(${Math.exp((at - cloud + .17) * (i + 1) * 1.7)})`
      }
    }
    tour.pace = .36; tour.at = 0; tour.rest = 0
    useView.setState({ place: 'dusk' }); useView.getState().face('w'); useView.getState().show('tour')
    see(last)
    box.current!.focus({ preventScroll: true })
    return () => { cancelAnimationFrame(frame); Object.assign(tour, { at: 0, pace: 1, rest: 0, x: 0, y: 0 }); useView.setState({ place: null }); leave() }
  }, [])

  // behind the large pictures the live board changes to the theme the player has chosen
  const pictures = scene === STOPS.skies && !flying, title = goal === scene ? scene : -1
  useEffect(() => { if (pictures) { const t = setTimeout(() => useView.setState({ place: null }), 900); return () => clearTimeout(t) } }, [pictures])

  useEffect(() => {
    const main = box.current!
    let heard = 0, strength = 0, down: { x: number; y: number } | null = null
    // while the camera is flying, more turns of the wheel mean nothing: they are part of the same push
    const step = (by: number) => { if (!flight.current.start) show(flight.current.to + by) }
    // a touchpad goes on sending long after the fingers have left it: only a new push counts
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const now = performance.now(), size = Math.abs(e.deltaY)
      // a flight takes longer than that, so someone who keeps turning the wheel goes on to the next scene
      const fresh = now - heard > 140 || size > strength * 1.6 + 8 || !calmed()
      heard = now; strength = size
      if (fresh && size > 3) step(Math.sign(e.deltaY))
    }
    const press = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY } }
    const lift = (e: PointerEvent) => {
      if (!down || e.pointerType === 'mouse') return
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null
      if (Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx)) step(-Math.sign(dy))
    }
    const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') { tour.x = (e.clientX / innerWidth) * 2 - 1; tour.y = 1 - (e.clientY / innerHeight) * 2 } }
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || (on.matches('input') && e.key.startsWith('Arrow')) || (on.closest('button') && (e.key === ' ' || e.key === 'Enter'))) return
      if (e.key === 'Home') show(0)
      else if (e.key === 'End') show(LAST)
      else if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) step(1)
      else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) step(-1)
      else return
      e.preventDefault()
    }
    main.addEventListener('wheel', wheel, { passive: false }); main.addEventListener('pointerdown', press); main.addEventListener('pointerup', lift); main.addEventListener('pointermove', move); addEventListener('keydown', key)
    return () => { main.removeEventListener('wheel', wheel); main.removeEventListener('pointerdown', press); main.removeEventListener('pointerup', lift); main.removeEventListener('pointermove', move); removeEventListener('keydown', key) }
  }, [show])

  const play = () => { enterWithOpening(); go('/play') }
  const again = () => { tour.rest = 0; put.current('before'); setTimeout(() => put.current('after'), 260) }
  return (
    <main ref={box} tabIndex={-1} className="absolute inset-0 touch-none overflow-hidden outline-none select-none">
      {/* a photograph of the game, until the game itself is ready */}
      <picture aria-hidden className={`pointer-events-none absolute inset-0 transition-opacity duration-[1400ms] ${ready ? 'opacity-0' : ''}`}>
        <source media="(max-aspect-ratio: 23/20)" srcSet={picture('hero-tall')} />
        <img src={picture('hero')} alt="" width="1920" height="1080" fetchPriority="high" className="size-full object-cover" />
      </picture>
      {/* banks of cloud that rush past in the dive */}
      <div ref={fog} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden opacity-0 will-change-[opacity]">
        {(ready || seen) && (
          <>
            <img src={picture('cloud')} alt="" width="1440" height="900" decoding="async" className="absolute inset-0 size-full object-cover" />
            <img src={picture('cloud')} alt="" width="1440" height="900" decoding="async" className="absolute inset-0 size-full rotate-180 object-cover mask-[radial-gradient(ellipse_at_50%_50%,transparent_12%,black_62%)]" />
          </>
        )}
      </div>

      <Skies on={pictures || (scene !== 4 && veiled && seen)} load={ready} />

      <Scene on={title === 0} className="tall:bg-[linear-gradient(to_bottom,rgb(11_11_13/.5),rgb(11_11_13/.3)_18%,transparent_40%)] items-center justify-between px-6 pt-[11vh] pb-[max(5vh,env(safe-area-inset-bottom))] text-center">
        <h1 className="w-[min(86vw,58rem,108vh)]"><Logo play className="w-full drop-shadow-[0_2px_18px_rgb(11_11_13/.6)]" /></h1>
        <div className="flex flex-col items-center">
          <Play onClick={play} />
          <button type="button" aria-label="Next scene" onClick={() => show(1)} className="mt-[2.5vh] grid h-14 w-11 place-items-center rounded-lg">
            <span aria-hidden className="block h-9 w-px overflow-hidden bg-ivory/30"><span className="block h-1/2 w-full bg-gold motion-safe:animate-[fall_2.2s_ease-in-out_infinite]" /></span>
          </button>
        </div>
        <Maker />
      </Scene>
      <Scene on={title === 1} className={`${SKY} items-start`}><Line>One side is glass.</Line></Scene>
      <Scene on={title === 2} className={`${SKY} items-end text-right`}><Line>The other is obsidian.</Line></Scene>
      <Scene on={title === 3} className={`${SKY} items-start justify-between`}>
        <Line>Every capture shatters.</Line>
        <Quiet onClick={again} className="flex items-center gap-3"><UndoIcon />Again</Quiet>
      </Scene>
      <Scene on={title === 5} className="wide:items-start wide:justify-center tall:items-center tall:pt-[14vh] tall:text-center">
        <Line>Your move.</Line>
        <Play onClick={play} className="mt-9 short:mt-4" />
        <Maker />
      </Scene>

      {/* always at hand after the first scene */}
      <div inert={scene === 0} className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-6 pt-[max(1rem,env(safe-area-inset-top))] transition-opacity duration-700 wide:px-[5vw] wide:pt-7 short:pt-3 ${scene === 0 ? 'opacity-0' : ''}`}>
        <button type="button" aria-label={`${BRAND.name}, back to the beginning`} onClick={() => show(0)} className="pointer-events-auto py-2"><Logo width="11rem" className="w-44 drop-shadow-[0_1px_8px_rgb(11_11_13/.8)] short:w-36" /></button>
        <Quiet onClick={play} className={`min-h-11! px-5 text-base! transition-opacity ${scene === LAST ? 'invisible' : 'pointer-events-auto'}`}>Play now</Quiet>
      </div>
      <nav aria-label="Scenes" className="absolute top-1/2 right-3 flex -translate-y-1/2 flex-col wide:right-[1.6vw]">
        {SCENES.map((name, i) => (
          <button key={name} type="button" aria-label={name} title={name} aria-current={goal === i ? 'step' : undefined} onClick={() => show(i)} className="group grid h-8 w-8 place-items-center short:h-6">
            <span className={`w-[3px] rounded-full transition-[height,background-color] duration-500 ${goal === i ? 'h-6 bg-gold short:h-4' : 'h-2 bg-ivory/45 group-hover:bg-ivory'}`} />
          </button>
        ))}
      </nav>
    </main>
  )
}

const SKY = 'pt-[13vh] tall:pt-[15vh] short:pt-14'
function Play({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`slab flex min-h-16 items-center gap-4 pr-10 pl-9 text-[1.4rem] font-medium tracking-[.01em] text-ivory focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory short:min-h-13 short:text-xl ${className}`}>
      Play now<svg aria-hidden viewBox="0 0 14 16" className="h-4 w-3.5 fill-[#f0cb86]"><path d="M1.200 1.300v13.400a.8.8 0 0 0 1.200.7l10.900-6.700a.8.8 0 0 0 0-1.400L2.400.6a.8.8 0 0 0-1.200.7z" /></svg>
    </button>
  )
}
function Maker() {
  return <p className="lifted absolute text-ivory/80 wide:bottom-[5vh] wide:left-[6vw] tall:inset-x-0 tall:bottom-[max(.8rem,env(safe-area-inset-bottom))] tall:text-center tall:text-sm">Made by <span className="text-ivory">{BRAND.maker}</span></p>
}
function Scene({ on, className, children }: { on: boolean; className: string; children: ReactNode }) {
  return <section inert={!on} data-on={on || undefined} className={`group/scene pointer-events-none absolute inset-0 flex flex-col px-7 pb-[max(9vh,env(safe-area-inset-bottom))] transition-opacity duration-700 wide:px-[6vw] [&_button]:pointer-events-auto ${on ? '' : 'opacity-0 duration-300'} ${className}`}>{children}</section>
}
/* A few large words. They come up out of the dark, one after another. Each has a window it rises into, wide enough for its shadow. */
function Line({ children }: { children: string }) {
  return (
    <h2 className="lifted-title font-title text-[clamp(2.9rem,min(6.6vw,14vh),7rem)] leading-[.98] text-balance tall:max-w-[13ch]">
      <span className="sr-only">{children}</span>
      {children.split(' ').map((word, i) => (
        <span key={i} aria-hidden className="-mx-[.4em] -mt-[.4em] -mb-[.28em] inline-block overflow-hidden px-[.4em] pt-[.4em] pb-[.4em] align-top not-last:mr-[-.16em]"><span className="inline-block translate-y-[155%] transition-transform duration-1000 ease-[cubic-bezier(.16,1,.3,1)] group-data-on/scene:translate-y-0 motion-reduce:transition-none" style={{ transitionDelay: `${i * 110}ms` }}>{word}</span></span>
      ))}
    </h2>
  )
}

/* The same board under four skies. Each new one sweeps over the last. They always take turns; pressing one goes there at once,
   makes it the player's theme, and the round goes on from there. */
function Skies({ on, load }: { on: boolean; load: boolean }) {
  const { theme, set } = useSettings(), [round, setRound] = useState(0), [order, setOrder] = useState<ThemeName[]>(['dusk'])
  const now = order.at(-1)!
  const turn = useCallback((to: ThemeName) => setOrder((o) => (o.at(-1) === to ? o : [...o.filter((t) => t !== to), to])), [])
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => turn(SKIES[(SKIES.findIndex(([id]) => id === now) + 1) % 4][0]), 3600)
    return () => clearTimeout(t)
  }, [on, round, now, turn])
  const pick = (id: ThemeName) => { setRound((n) => n + 1); turn(id); set({ theme: id }) }
  return (
    <section aria-label="Themes" inert={!on} className={`absolute inset-0 isolate overflow-hidden transition-opacity duration-1000 ${on ? '' : 'pointer-events-none opacity-0'}`}>
      {load && SKIES.map(([id]) => {
        const place = order.indexOf(id)
        return (
          <picture key={`${id} ${place === order.length - 1}`} aria-hidden style={{ zIndex: place + 1 }} className={`absolute inset-0 ${place < 0 ? 'opacity-0' : place === order.length - 1 && order.length > 1 ? 'sweep' : ''}`}>
            <source media="(max-aspect-ratio: 23/20)" srcSet={picture(`sky-${id}-tall`)} />
            <img src={picture(`sky-${id}`)} alt="" width="1920" height="1080" decoding="async" className="size-full object-cover tall:object-[50%_28%]" />
          </picture>
        )
      })}
      <div className="absolute inset-0 z-10 bg-[linear-gradient(to_top,rgb(11_11_13/.78),transparent_46%)] tall:bg-[linear-gradient(to_top,rgb(11_11_13/.78),transparent_46%),linear-gradient(to_bottom,rgb(11_11_13/.5),transparent_15%)]" />
      <div className="absolute inset-x-0 bottom-0 z-10 px-7 pb-[max(5vh,env(safe-area-inset-bottom))] wide:px-[6vw]">
        <h2 key={now} className="lifted-title arrive font-title text-[clamp(2.9rem,min(6.6vw,14vh),7rem)] leading-none">{SKIES.find(([id]) => id === now)![1]}</h2>
        <div role="radiogroup" aria-label="Theme" className="mt-[4vh] flex gap-x-[min(3vw,3rem)] pr-10 max-sm:gap-x-4 short:mt-2">
          {SKIES.map(([id, name]) => (
            <label key={id} className="group min-w-0 flex-1 cursor-pointer has-focus-visible:outline has-focus-visible:outline-offset-4 has-focus-visible:outline-gold">
              <input type="radio" name="place" checked={theme === id} onChange={() => pick(id)} onClick={() => pick(id)} className="sr-only" />
              <span aria-hidden className="block h-px overflow-hidden bg-ivory/30">
                <span key={now === id ? round : -1} className={`block h-full origin-left bg-gold ${now === id && on ? 'animate-[unroll_3.6s_linear]' : 'scale-x-0'}`} />
              </span>
              <span className={`flex min-h-12 items-start pt-3 text-lg leading-tight transition-colors max-sm:text-base ${now === id ? 'text-ivory' : 'text-ivory/60 group-hover:text-ivory'}`}>{name}</span>
            </label>
          ))}
        </div>
      </div>
    </section>
  )
}
