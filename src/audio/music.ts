import { useSettings, type Track } from '@/stores/settings'

type Song = { id: Exclude<Track, 'all'>; title: string }
/* All by Scott Buckley, CC BY 4.0. The credit has to stay where players can see it. */
export const SONGS: Song[] = [
  { id: 'skyward', title: 'Skyward' }, { id: 'shadows-and-dust', title: 'Shadows and Dust' }, { id: 'aurora', title: 'Aurora' },
]
const FADE = .7, RISE = 2.5

/* Streams the chosen piece, or all of them in turn. It fades between them, and rests while the page is hidden or the volume is at nothing. */
export function startMusic(ctx: AudioContext) {
  const player = new Audio(), out = new GainNode(ctx, { gain: 0 })
  player.preload = 'none'
  ctx.createMediaElementSource(player).connect(out).connect(ctx.destination)
  const settings = () => useSettings.getState()
  let now = '', timer = 0

  const level = (to: number, seconds: number) => {
    const { gain } = out, t = ctx.currentTime
    gain.cancelScheduledValues(t); gain.setValueAtTime(gain.value, t); gain.linearRampToValueAtTime(to, t + seconds)
  }
  const wanted = () => (settings().track === 'all' ? now || SONGS[0].id : settings().track)
  const rest = () => !settings().music || document.hidden

  function play(rise = RISE) {
    clearTimeout(timer)
    if (rest()) return
    const id = wanted()
    if (id !== now) { now = id; player.src = `${import.meta.env.BASE_URL}audio/${id}.mp3` }
    player.play().then(() => level(settings().music ** 2, rise), (e: Error) => { if (e.name !== 'AbortError') console.warn(`Music could not play: ${e.message}`) })
  }
  const fade = (then: () => void) => { clearTimeout(timer); level(0, FADE); timer = window.setTimeout(then, FADE * 1000 + 40) }

  player.addEventListener('ended', () => {
    if (settings().track === 'all') { now = SONGS[(SONGS.findIndex((s) => s.id === now) + 1) % SONGS.length].id; player.src = `${import.meta.env.BASE_URL}audio/${now}.mp3` }
    play()
  })
  const seen = () => { if (document.hidden) { level(0, .2); timer = window.setTimeout(() => player.pause(), 250) } else play(1) }
  document.addEventListener('visibilitychange', seen)
  const stop = useSettings.subscribe((s, was) => {
    if (s.track !== was.track && wanted() !== now) fade(() => play())
    else if (s.music !== was.music) {
      if (!s.music) fade(() => player.pause())
      else if (player.paused || !was.music) play(.4)
      else level(s.music ** 2, .1)
    }
  })
  play()
  return () => { clearTimeout(timer); stop(); document.removeEventListener('visibilitychange', seen); player.pause(); player.removeAttribute('src') }
}
