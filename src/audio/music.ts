import { useSettings, type Track } from '@/stores/settings'

type Song = { id: Exclude<Track, 'all'>; title: string }
/* All by Scott Buckley, CC BY 4.0. The licence asks for a credit players can find: it is in Settings, under Credits. */
export const SONGS: Song[] = [
  { id: 'skyward', title: 'Skyward' }, { id: 'shadows-and-dust', title: 'Shadows and Dust' }, { id: 'aurora', title: 'Aurora' },
]
const FADE = .7, RISE = 2.5
const OVERLAP = 9        // the pieces end in up to five seconds of silence, so the next one starts this long before the end

type Deck = { el: HTMLAudioElement; out: GainNode; timer: number }

/* Music without end: the chosen piece again and again, or all of them in turn, each starting while the last fades away.
   It rests only when the player stops it, the volume is at nothing, or the page is hidden. */
export function startMusic(ctx: AudioContext) {
  const settings = () => useSettings.getState(), awake = () => settings().playing && settings().music > 0 && !document.hidden
  const decks = [0, 1].map<Deck>(() => {
    const el = new Audio(), out = new GainNode(ctx, { gain: 0 })
    el.preload = 'none'
    ctx.createMediaElementSource(el).connect(out).connect(ctx.destination)
    return { el, out, timer: 0 }
  })
  let on = decks[0], now: Song['id'] | null = null

  const level = ({ out: { gain } }: Deck, to: number, seconds: number) => {
    const t = ctx.currentTime
    gain.cancelScheduledValues(t); gain.setValueAtTime(gain.value, t); gain.linearRampToValueAtTime(to, t + seconds)
  }
  const hush = (d: Deck, seconds: number) => {
    clearTimeout(d.timer)
    if (!d.el.paused) { level(d, 0, seconds); d.timer = window.setTimeout(() => d.el.pause(), seconds * 1000 + 40) }
  }
  function start(rise: number) {
    const d = on
    clearTimeout(d.timer)
    d.el.play().then(() => { if (d === on && awake()) level(d, settings().music ** 2, rise) }, (e: Error) => {
      if (e.name !== 'AbortError') { console.warn(`Music could not play: ${e.message}`); again(d) }
    })
  }
  const again = (d: Deck) => { clearTimeout(d.timer); d.timer = window.setTimeout(() => { if (d === on && awake()) change(now!) }, 5000) }
  /* Puts a piece on the other deck. The old one is faded out, or left to finish by itself. */
  function change(id: Song['id'], finish = false) {
    const old = on
    on = decks[old === decks[0] ? 1 : 0]; now = id
    if (!finish) hush(old, FADE)
    on.el.src = `${import.meta.env.BASE_URL}audio/${id}.mp3`
    on.out.gain.cancelScheduledValues(0); on.out.gain.value = 0
    start(RISE)
  }
  const wanted = () => (settings().track === 'all' ? now ?? SONGS[0].id : settings().track as Song['id'])
  const next = () => (settings().track === 'all' ? SONGS[(SONGS.findIndex((s) => s.id === now) + 1) % SONGS.length].id : now!)
  function follow(rise = RISE) {
    if (!awake()) decks.forEach((d) => hush(d, document.hidden ? .2 : FADE))
    else if (wanted() !== now) change(wanted())
    else start(rise)
  }

  for (const d of decks) {
    d.el.addEventListener('timeupdate', () => { if (d === on && awake() && d.el.duration - d.el.currentTime < OVERLAP) change(next(), true) })
    d.el.addEventListener('ended', () => { if (d === on && awake()) change(next()) })
    d.el.addEventListener('error', () => { if (d === on && now) again(d) })
    // the media keys on a keyboard or headphones can stop it too: the button has to agree
    d.el.addEventListener('pause', () => { if (d === on && awake() && !d.el.ended) settings().set({ playing: false }) })
    d.el.addEventListener('play', () => { if (d === on && !settings().playing) settings().set({ playing: true }) })
  }
  const seen = () => follow(1)
  document.addEventListener('visibilitychange', seen)
  const stop = useSettings.subscribe((s, was) => {
    if (s.track !== was.track || s.playing !== was.playing || !s.music !== !was.music) follow(.8)
    else if (s.music !== was.music && awake()) level(on, s.music ** 2, .1)
  })
  follow()
  return () => { stop(); document.removeEventListener('visibilitychange', seen); now = null; for (const d of decks) { clearTimeout(d.timer); d.el.pause(); d.el.removeAttribute('src') } }
}
