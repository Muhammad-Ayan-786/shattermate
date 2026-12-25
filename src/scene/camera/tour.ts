import * as THREE from 'three'
import { STOPS } from '@/stores/tour'
import { fit, type Pose, type ViewSpec } from './views'

/* The landing page's film: between the two kings, close to the glass, close to the stone, down into the cloud,
   up beside a capture, and away until the board is small. */
const free = { fill: 9, tall: 9 }
export const KEYS: (ViewSpec & { at: number; rest?: boolean })[] = [
  { at: STOPS.title, rest: true, eye: [9.3, .92, 1.75], look: [2.2, 1.42, 0], fov: 32, ...free, slide: [0, .035], upright: { eye: [17.5, 1.5, 3.9], look: [2.2, .9, 0], fov: 36, slide: [0, .075] } },
  { at: .5, eye: [7.6, 1.5, 5.2], look: [2.4, .9, 2.4], fov: 30, ...free },
  { at: STOPS.glass, rest: true, eye: [4.9, 1.05, 6.4], look: [2.05, .74, 3.3], fov: 29, ...free, slide: [.03, .11], upright: { eye: [5.6, 1.3, 7.4], look: [2.5, .62, 3.5], fov: 34 } },
  { at: 1.5, eye: [6.9, 1.7, 1.2], look: [2.4, .8, -.4], fov: 32, ...free },
  { at: STOPS.stone, rest: true, eye: [4.7, 1.0, -.9], look: [2.75, .74, -3.5], fov: 31, ...free, slide: [-.03, .09], upright: { eye: [5.0, 1.25, .2], look: [2.5, .62, -3.5], fov: 36 } },
  { at: 2.28, eye: [9.0, .2, 2.5], look: [1.5, -.2, -1], fov: 40, ...free },
  { at: STOPS.cloud, eye: [2, -1.5, 9.5], look: [-1, -.6, 0], fov: 46, ...free },
  { at: 2.75, eye: [-6.8, .6, 4.2], look: [-.6, .4, .2], fov: 42, ...free, upright: { fov: 56 } },
  // from the side, over the empty squares, so nothing stands between the camera and the two rooks
  { at: STOPS.capture, rest: true, eye: [-4.5, 1.35, -.15], look: [-.5, .66, .3], fov: 34, ...free, slide: [.04, .10], upright: { eye: [-5.6, 1.7, -.4], fov: 50 } },
  { at: 3.5, eye: [-.5, 3.4, 9.5], look: [0, .4, 0], fov: 38, ...free },
  { at: STOPS.skies, rest: true, ...SKY_VIEW() },
  { at: 4.5, eye: [13.5, 13.0, 13.5], look: [0, -.4, 0], fov: 32, ...free },
  { at: STOPS.end, rest: true, eye: [6.0, 21.0, 6.0], look: [0, 0, 0], fov: 30, fill: .52, tall: .88, slide: [.20, .01], upright: { fill: .98, slide: [0, .10] } },
]
/* The camera of the four large pictures. Every sky is photographed from here, so the board stays while the world changes. */
export function SKY_VIEW(): ViewSpec { return { eye: [11.4, 2.35, 5.2], look: [.2, .74, -.2], fov: 37, fill: 9, tall: 9, slide: [-.005, .055], upright: { eye: [25.5, 6.8, 11.6], look: [0, .3, 0], fov: 41, slide: [-.05, .10] } } }
type Key = Pose & { at: number; rest: boolean }

export function tourOf(aspect: number): Key[] {
  return KEYS.map(({ at, rest = false, ...spec }) => ({ ...fit(aspect < 1.15 ? { ...spec, ...spec.upright } : spec, aspect), at, rest }))
}

const mix = (keys: Key[], i: number, k: number, read: (p: Key) => number) => {
  const a = keys[i], b = keys[i + 1], span = b.at - a.at
  const lean = (n: number) => (keys[n].rest || !keys[n - 1] || !keys[n + 1] ? 0 : (read(keys[n + 1]) - read(keys[n - 1])) / (keys[n + 1].at - keys[n - 1].at))
  const k2 = k * k, k3 = k2 * k
  return (2 * k3 - 3 * k2 + 1) * read(a) + (k3 - 2 * k2 + k) * span * lean(i) + (3 * k2 - 2 * k3) * read(b) + (k3 - k2) * span * lean(i + 1)
}
const READ = { ex: (p: Key) => p.eye.x, ey: (p: Key) => p.eye.y, ez: (p: Key) => p.eye.z, lx: (p: Key) => p.look.x, ly: (p: Key) => p.look.y, lz: (p: Key) => p.look.z, fov: (p: Key) => p.fov, sx: (p: Key) => p.slide[0], sy: (p: Key) => p.slide[1] }

/* Writes the camera's place at a point of the film into `out`. `still`: go from scene to scene without flying. */
export function placeAt(keys: Key[], at: number, still: boolean, out: Pose) {
  at = THREE.MathUtils.clamp(at, 0, STOPS.end)
  let i = keys.length - 2
  while (i > 0 && keys[i].at > at) i--
  if (still) {
    const key = keys.find((k) => k.at === Math.round(at))!
    out.eye.copy(key.eye); out.look.copy(key.look); out.fov = key.fov; out.slide[0] = key.slide[0]; out.slide[1] = key.slide[1]
    return
  }
  const k = (at - keys[i].at) / (keys[i + 1].at - keys[i].at), go = (read: (p: Key) => number) => mix(keys, i, k, read)
  out.eye.set(go(READ.ex), go(READ.ey), go(READ.ez)); out.look.set(go(READ.lx), go(READ.ly), go(READ.lz))
  out.fov = go(READ.fov); out.slide[0] = go(READ.sx); out.slide[1] = go(READ.sy)
}
