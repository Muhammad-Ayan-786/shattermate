import { useSettings } from '@/stores/settings'
import { startMusic } from './music'
import type { Made } from './maker'
import { RATE, type SoundName } from './synth'

type How = { pan?: number; low?: number }       // left or right; below 1 is deeper
type Desk = { ctx: AudioContext; into: GainNode; echo: GainNode; volume: GainNode; room: ConvolverNode; stopMusic: () => void }
let desk: Desk | null = null
const made = new Map<Made['name'], AudioBuffer>()

const buffer = (sides: Float32Array[]) => {
  const b = new AudioBuffer({ numberOfChannels: sides.length, length: sides[0].length, sampleRate: RATE })
  sides.forEach((s, i) => b.copyToChannel(s as Float32Array<ArrayBuffer>, i))
  return b
}
const loudness = () => useSettings.getState().sound ** 2      // ears hear steps in this way

/* Browsers allow sound only after the player has touched the page. */
function open() {
  if (desk) { if (desk.ctx.state === 'suspended') void desk.ctx.resume(); return }
  const ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: RATE })      // the echo must match the sounds
  const volume = new GainNode(ctx, { gain: loudness() }), into = new GainNode(ctx), echo = new GainNode(ctx, { gain: .22 })
  const limit = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 6, attack: .002, release: .16 })
  into.connect(volume)
  const room = new ConvolverNode(ctx, { buffer: made.get('echo') ?? null })
  echo.connect(room).connect(volume)
  volume.connect(limit).connect(ctx.destination)
  desk = { ctx, into, echo, volume, room, stopMusic: startMusic(ctx) }
}

export function sound(name: SoundName, { pan = 0, low = 1 }: How = {}) {
  const buffer = made.get(name)
  if (!buffer || !desk || desk.ctx.state !== 'running' || !useSettings.getState().sound || document.hidden) return
  const { ctx, into, echo } = desk
  // never exactly the same twice
  const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: low * (.97 + Math.random() * .06) })
  const place = new StereoPannerNode(ctx, { pan: Math.max(-.6, Math.min(.6, pan)) })
  source.connect(place)
  place.connect(into)
  place.connect(echo)
  source.start()
}

/* Builds the sounds in the background and waits for the first touch. Returns a way to stop. */
export function startSound() {
  const maker = made.has('echo') ? null : new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' })
  if (maker) maker.onmessage = ({ data }: MessageEvent<Made>) => {
    made.set(data.name, buffer(data.sides))
    if (data.name !== 'echo') return
    if (desk) desk.room.buffer = made.get('echo')!
    maker.terminate()
  }
  const events = ['pointerup', 'keydown'] as const
  events.forEach((e) => addEventListener(e, open, true))
  const stop = useSettings.subscribe((now, was) => { if (desk && now.sound !== was.sound) desk.volume.gain.setTargetAtTime(loudness(), desk.ctx.currentTime, .03) })
  return () => { maker?.terminate(); events.forEach((e) => removeEventListener(e, open, true)); stop(); desk?.stopMusic(); void desk?.ctx.close(); desk = null }
}
