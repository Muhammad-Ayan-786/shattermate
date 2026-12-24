/* Every sound effect is made here from plain maths: no recordings. Each function returns samples between -1 and 1. */
export const RATE = 44100
const TAU = Math.PI * 2

/* Repeatable random numbers, so a sound is the same every time it is built. */
function dice(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647) }

class Tape {
  readonly data: Float32Array
  constructor(seconds: number) { this.data = new Float32Array(Math.ceil(seconds * RATE)) }

  /* A struck tone that dies away. 'to' lets the pitch fall; 'soft' is the time it takes to begin. */
  tone(at: number, hz: number, gain: number, decay: number, { to = hz, slide = .05, soft = .0006 } = {}) {
    const from = Math.floor(at * RATE), end = Math.min(this.data.length, from + Math.ceil((decay * 7 + soft) * RATE))
    let phase = 0
    for (let i = from; i < end; i++) {
      const t = (i - from) / RATE
      phase += (TAU * (to + (hz - to) * Math.exp(-t / slide))) / RATE
      this.data[i] += Math.sin(phase) * gain * Math.min(1, t / soft) * Math.exp(-t / decay)
    }
    return this
  }
  /* Noise kept between two pitches, with its own rise and fall. */
  hiss(at: number, low: number, high: number, gain: number, shape: (t: number) => number, seconds: number, rnd: () => number) {
    const from = Math.floor(at * RATE), end = Math.min(this.data.length, from + Math.ceil(seconds * RATE))
    const a = 1 - Math.exp((-TAU * high) / RATE), b = 1 - Math.exp((-TAU * low) / RATE)
    let one = 0, two = 0, under = 0
    for (let i = from; i < end; i++) {
      one += a * (rnd() * 2 - 1 - one); two += a * (one - two); under += b * (two - under)
      this.data[i] += (two - under) * gain * shape((i - from) / RATE)
    }
    return this
  }
  /* Gently rounds off peaks, sets the loudness, and fades the very end so it cannot click. */
  done(peak: number) {
    const { data } = this
    let top = 0
    for (let i = 0; i < data.length; i++) top = Math.max(top, Math.abs(data[i]))
    const fade = Math.min(data.length, Math.floor(.02 * RATE))
    for (let i = 0; i < data.length; i++) data[i] = (Math.tanh((data[i] / top) * 1.3) / Math.tanh(1.3)) * peak * Math.min(1, (data.length - 1 - i) / fade)
    return data
  }
}
const fall = (decay: number) => (t: number) => Math.exp(-t / decay)
const swell = (length: number, peak: number) => (t: number) => { const u = t / length; return u >= 1 ? 0 : (u < peak ? Math.sin((u / peak) * Math.PI / 2) : Math.cos(((u - peak) / (1 - peak)) * Math.PI / 2)) ** 2 }

export const SOUNDS = {
  /* a fingertip on glass */
  pick: () => new Tape(.35).tone(0, 1870, .5, .028).tone(0, 3120, .25, .045).tone(0, 5240, .1, .03).hiss(0, 900, 5000, .5, fall(.004), .03, dice(3)).done(.16),

  /* a weighted piece set down on stone */
  land: () => new Tape(.6)
    .tone(0, 210, 1, .055, { to: 165, slide: .02 }).tone(0, 437, .5, .034).tone(0, 911, .30, .022).tone(.001, 1660, .16, .016).tone(.001, 2930, .07, .05)
    .hiss(0, 250, 2600, 2.2, fall(.006), .05, dice(11)).hiss(.018, 200, 1400, .5, fall(.012), .06, dice(12)).done(.5),

  /* air, as a piece flies */
  rush: () => new Tape(.5).hiss(0, 240, 1500, 1, swell(.46, .62), .46, dice(21)).hiss(.05, 900, 4200, .35, swell(.4, .7), .4, dice(22)).done(.13),

  /* cracks racing through, faster and faster */
  crack: () => {
    const tape = new Tape(.6), rnd = dice(31)
    for (let i = 0; i < 26; i++) {
      const at = i ? .36 * (1 - (1 - i / 26) ** 1.7) + rnd() * .008 : 0, hard = i ? .25 + (.55 * i) / 26 : 1
      tape.hiss(at, 1500, 9000, 3.2 * hard, fall(.0016 + rnd() * .002), .02, rnd).tone(at, 1900 + rnd() * 4200, .22 * hard, .004 + rnd() * .012).tone(at, 520 + rnd() * 380, .28 * hard, .006)
    }
    return tape.done(.42)
  },

  /* glass bursting, then a rain of splinters */
  glass: () => {
    const tape = new Tape(1.9), rnd = dice(41)
    tape.hiss(0, 700, 11000, 3, fall(.035), .25, rnd).hiss(0, 2600, 13000, 1.3, fall(.16), .8, rnd).tone(0, 128, 1.1, .10, { to: 62 })
    for (let i = 0; i < 95; i++) {
      const at = rnd() ** 2.3 * 1.15, hz = 1700 + rnd() ** 1.4 * 7800, g = (.05 + rnd() * .17) * Math.exp(-at * 1.7), d = .02 + rnd() ** 2 * .17
      tape.tone(at, hz, g, d).tone(at, hz * (1.48 + rnd() * .12), g * .45, d * .6)
    }
    return tape.done(.62)
  },

  /* volcanic glass: lower, denser, with grit */
  stone: () => {
    const tape = new Tape(1.6), rnd = dice(51)
    tape.hiss(0, 260, 6000, 3.6, fall(.04), .3, rnd).hiss(0, 900, 7000, 1.1, fall(.17), .8, rnd).tone(0, 132, 1.1, .11, { to: 74 })
    for (let i = 0; i < 70; i++) {
      const at = rnd() ** 2.1 * .95, hz = 720 + rnd() ** 1.5 * 4200, g = (.06 + rnd() * .16) * Math.exp(-at * 2), d = .010 + rnd() ** 2 * .07
      tape.tone(at, hz, g, d).hiss(at, 500, 4000, g * 4, fall(.004), .02, rnd)
    }
    return tape.done(.62)
  },

  /* the weight of a queen or rook going down */
  boom: () => new Tape(2.2).tone(0, 88, .8, .42, { to: 40, slide: .11, soft: .004 }).tone(0, 190, .75, .20, { to: 92, slide: .09, soft: .003 }).tone(0, 380, .3, .09, { to: 178, slide: .07, soft: .002 })
    .hiss(0, 60, 420, 3.6, fall(.20), 1.4, dice(61)).done(.72),

  /* check: one deep hit with metal in it */
  check: () => new Tape(2.6).tone(0, 74, .8, .5, { to: 55, slide: .05, soft: .002 }).tone(.004, 110, .62, .75).tone(.004, 164.8, .50, .9).tone(.004, 233.1, .30, .7).tone(.004, 349.2, .18, .5).tone(.004, 523.3, .08, .3)
    .hiss(0, 60, 700, 1.2, fall(.05), .3, dice(71)).done(.62),

  /* a pawn becomes something greater */
  promote: () => {
    const tape = new Tape(2.6);
    [293.66, 440, 587.33, 739.99, 880, 1174.66].forEach((hz, i) => tape.tone(i * .075, hz, .4, .65, { soft: .006 }).tone(i * .075, hz * 2.76, .09, .22, { soft: .003 }).tone(i * .075, hz * 2, .13, .4, { soft: .006 }))
    return tape.hiss(0, 3500, 10000, .28, swell(1.1, .5), 1.1, dice(81)).done(.34)
  },

  /* the king has fallen: a low open chord */
  mate: () => {
    const tape = new Tape(5);
    [[73.42, .7], [110, .7], [146.83, .65], [220, .45], [293.66, .28], [440, .10]].forEach(([hz, g], i) => tape.tone(.02 * i, hz, g, 1.5, { soft: .03 }).tone(.02 * i, hz * 1.004, g * .6, 1.4, { soft: .05 }))
    return tape.tone(0, 66, 1.1, .6, { to: 36.7, slide: .12, soft: .003 }).done(.68)
  },

  /* a draw: the same chord, soft and unfinished */
  draw: () => {
    const tape = new Tape(4);
    [[110, .8], [164.81, .6], [246.94, .35], [329.63, .15]].forEach(([hz, g], i) => tape.tone(.05 * i, hz, g, 1.1, { soft: .12 }).tone(.05 * i, hz * 1.003, g * .6, 1, { soft: .15 }))
    return tape.done(.4)
  },
} satisfies Record<string, () => Float32Array>
export type SoundName = keyof typeof SOUNDS

/* The size of the open sky: a soft echo that every sound shares. */
export function space(seconds = 2.4, seed = 91): Float32Array {
  const tape = new Tape(seconds)
  return tape.hiss(.012, 180, 4200, 1, (t) => Math.exp(-t / .55), seconds - .02, dice(seed)).done(.5)
}
