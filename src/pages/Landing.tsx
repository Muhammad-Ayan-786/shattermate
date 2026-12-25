import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Game } from '@/core/game'
import type { GameState } from '@/core/types'
import { usePlay } from '@/stores/game'
import { useSettings, type ThemeName } from '@/stores/settings'
import { enterWithOpening } from '@/stores/opening'
import { STOPS, tour } from '@/stores/tour'
import { useView } from '@/stores/view'
import { Action } from '@/ui/controls'

const picture = (name: string) => `${import.meta.env.BASE_URL}images/${name}.webp`
const PLACES: [ThemeName, string][] = [['dusk', 'Dusk'], ['night', 'Night'], ['aurora', 'Aurora'], ['hall', 'Marble Hall']]

/* A rook takes a rook, from a middle game where that is a good move. */
const POSITION = '3r2k1/pp3ppp/2n1b3/4p3/3R4/2N1BP2/PPP3PP/2K5 b - - 0 1'
function scenes(): { start: GameState; before: GameState; after: GameState } {
  const game = new Game('tour-capture', POSITION), before = game.state
  game.play({ v: 1, gameId: 'tour-capture', ply: 0, by: 'b', from: 'd8', to: 'd4', sentAt: 0 })
  return { start: new Game('tour').state, before, after: game.state }
}

/* The front page. Scrolling flies the camera: through the cloud, past a capture, by the four themes, to the board again. */
export function Landing() {
  const box = useRef<HTMLElement>(null), slices = useRef<HTMLDivElement>(null), fog = useRef<HTMLDivElement>(null), captions = useRef<(HTMLDivElement | null)[]>([]), go = useNavigate(), ready = useView((s) => s.ready)
  const { theme, set } = useSettings(), [moved, setMoved] = useState(false)

  useEffect(() => {
    const main = box.current!, all = scenes(), { show, leave } = usePlay.getState()
    let on: keyof typeof all | null = null
    const put = (next: keyof typeof all) => { if (on !== next) { on = next; show(all[next]) } }
    let warm = 40, frame = 0, last = performance.now()
    /* The scene glides after the scroll; the pictures stick to it. */
    const see = (now: number) => {
      frame = requestAnimationFrame(see)
      if (!main.clientHeight) return          // the page is being taken away: 0 / 0 would send the camera nowhere, for good
      const seen = main.scrollTop / main.clientHeight, gap = seen - tour.at
      tour.at = Math.abs(gap) < .0005 ? seen : tour.at + gap * (1 - Math.exp((last - now) / 190)); last = now
      const { at } = tour, behind = Math.min(at, seen) > STOPS.covered
      // the pieces change places while the camera is inside the cloud, and again behind the pictures
      if (at < STOPS.cloud || behind) put('start')
      else if (at < STOPS.capture - .15 || on === 'start') put('before')
      else if (on === 'before' && at < STOPS.themes + .2) put('after')
      const place = behind ? null : 'dusk'
      if (useView.getState().place !== place) useView.setState({ place })
      const thick = Math.min(1, Math.max(0, 1.25 - Math.abs(at - STOPS.cloud) / .34)), banks = fog.current!
      const unseen = useView.getState().ready && warm > 0 && warm--
      banks.style.opacity = `${Math.max(thick * thick * (3 - 2 * thick), unseen ? .004 : 0)}`          // drawn unseen at first, so that its first real appearance does not stutter
      for (let i = 0; i < banks.children.length; i++) (banks.children[i] as HTMLElement).style.transform = `scale(${unseen ? 1 : Math.exp((at - STOPS.cloud + .43) * (i + 1) * .95)})`
      const clamp = (n: number) => `${Math.max(0, Math.min(1, n))}`
      captions.current[0]!.style.opacity = clamp(Math.min((at - STOPS.capture + .3) / .25, (STOPS.themes + .08 - seen) / .16))
      captions.current[1]!.style.opacity = clamp((seen - STOPS.end + .5) / .4)
      const shown = (seen - STOPS.themes - .05) / (STOPS.covered - STOPS.themes - .1), { children } = slices.current!
      if (slices.current!.inert !== shown < .3) slices.current!.inert = shown < .3         // not to be pressed before it can be seen
      for (let i = 0; i < children.length; i++) (children[i] as HTMLElement).style.opacity = clamp(shown * 2.2 - i * .4)
    }
    tour.pace = .36
    useView.getState().face('w'); useView.getState().show('tour')
    see(last)
    main.focus({ preventScroll: true })
    return () => { cancelAnimationFrame(frame); tour.pace = 1; tour.at = 0; useView.setState({ place: null }); leave() }
  }, [])

  // once the scene stands, the later pictures are fetched and unpacked, so that none of it happens in the middle of a scroll
  useEffect(() => {
    if (ready) for (const img of box.current!.querySelectorAll('img')) { img.loading = 'eager'; img.decode().catch(() => {}) }
  }, [ready])

  const play = <Action onClick={() => { enterWithOpening(); go('/play') }} className="lifted bg-obsidian/55 px-12 text-xl">Play Now</Action>
  return (
    <main ref={box} tabIndex={-1} onScroll={moved ? undefined : () => setMoved(true)} className="absolute inset-0 overflow-y-auto overscroll-none outline-none [scrollbar-width:none]">
      {/* a photograph of the game, until the game itself is ready */}
      <picture aria-hidden className={`pointer-events-none fixed inset-0 transition-opacity duration-[1400ms] ${ready ? 'opacity-0' : ''}`}>
        <source media="(max-aspect-ratio: 23/20)" srcSet={picture('hero-tall')} />
        <img src={picture('hero')} alt="" width="1920" height="1080" fetchPriority="high" className="size-full object-cover" />
      </picture>
      {/* banks of cloud that rush past in the dive */}
      <div ref={fog} aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden opacity-0 will-change-[opacity]">
        {(ready || moved) && (          // not needed for the first screen
          <>
            <img src={picture('cloud')} alt="" width="1440" height="900" decoding="async" className="absolute inset-0 size-full object-cover" />
            <img src={picture('cloud')} alt="" width="1440" height="900" decoding="async" className="absolute inset-0 size-full rotate-180 object-cover mask-[radial-gradient(ellipse_at_50%_50%,transparent_12%,black_62%)]" />
          </>
        )}
      </div>

      <section className="relative flex h-dvh flex-col items-center justify-between px-6 pt-[8vh] pb-[max(7vh,env(safe-area-inset-bottom))]">
        <h1 className="lifted font-title text-[clamp(3.6rem,min(12vw,20vh),10rem)] leading-none">Skygambit</h1>
        <div className="relative">
          {play}
          <span aria-hidden className="absolute top-full left-1/2 mt-4 h-[4vh] w-px overflow-hidden bg-gold/25 short:hidden"><span className="block h-1/2 w-full bg-gold motion-safe:animate-[fall_2.6s_ease-in-out_infinite]" /></span>
        </div>
      </section>

      <div className="h-[120dvh]" />
      <section className="h-[220dvh]">
        <div ref={(e) => { captions.current[0] = e }} className="sticky top-0 flex h-dvh items-end bg-[linear-gradient(to_top,rgb(11_11_13/.6),transparent_45%)] px-7 pb-[9vh] wide:px-[5vw]">
          <h2 className="lifted max-w-[9ch] font-title text-[clamp(2.6rem,min(6vw,13vh),5.5rem)] leading-none wide:max-w-none">Every capture shatters.</h2>
        </div>
      </section>

      <section aria-label="Themes" className="relative -mt-[100dvh] h-[250dvh]">
        <div ref={slices} role="radiogroup" aria-label="Theme" className="sticky top-0 flex h-dvh overflow-hidden tall:flex-col">
          {PLACES.map(([id, name]) => (
            <label key={id} className="group relative min-h-0 min-w-0 flex-1 cursor-pointer opacity-0 will-change-[opacity] overflow-hidden border-gold/70 transition-[flex-grow] duration-700 ease-[cubic-bezier(.22,1,.36,1)] not-last:border-r tall:not-last:border-r-0 tall:not-last:border-b hover:grow-[1.5] has-focus-visible:grow-[1.5] motion-reduce:transition-none">
              <input type="radio" name="place" checked={theme === id} onChange={() => set({ theme: id })} className="peer sr-only fixed! top-1/2 left-1/2" />{/* fixed: otherwise choosing one scrolls the page */}
              <picture>
                <source media="(max-aspect-ratio: 23/20)" srcSet={picture(`place-${id}-wide`)} />
                <img src={picture(`place-${id}`)} alt="" width="700" height="1200" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
              </picture>
              <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(11_11_13/.72),transparent_48%)] tall:bg-[linear-gradient(to_right,rgb(11_11_13/.72),transparent_60%)]" />
              <span className="lifted absolute inset-x-0 bottom-[7vh] text-center font-title text-3xl tall:bottom-6 tall:px-7 tall:text-left peer-checked:[&>span]:border-gold peer-focus-visible:[&>span]:outline">
                <span className="border-b border-transparent pb-1.5 outline-offset-8 outline-gold transition-colors">{name}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="h-dvh">
        <div ref={(e) => { captions.current[1] = e }} className="flex flex-col items-center px-6 pt-[11vh] text-center short:pt-[5vh]">
        <h2 className="lifted mb-[4vh] font-title text-[clamp(3.4rem,min(8vw,17vh),7.5rem)] leading-none">Your move.</h2>
        {play}
        </div>
      </section>
    </main>
  )
}
