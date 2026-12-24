import { SOUNDS, space, type SoundName } from './synth'

/* Runs beside the page, so building the sounds never holds up a frame. */
export type Made = { name: SoundName | 'echo'; sides: Float32Array[] }
const send = (made: Made) => postMessage(made, { transfer: made.sides.map((s) => s.buffer) })

for (const name of Object.keys(SOUNDS) as SoundName[]) send({ name, sides: [SOUNDS[name]()] })
send({ name: 'echo', sides: [space(), space(2.4, 97)] })
