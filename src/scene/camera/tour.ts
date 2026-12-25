import * as THREE from 'three'
import type { ThemeName } from '@/stores/settings'
import { STOPS } from '@/stores/tour'
import { fit, viewOf, type Pose, type ViewSpec } from './views'

/* The landing page's flight: down from the board into the cloud, up beside a capture, round it, and away. */
const free = { fill: 9, tall: 9 }
const KEYS: (ViewSpec & { at: number; rest?: boolean })[] = [
  { at: 0, rest: true, eye: [-6.8, 3.9, 10.4], look: [0, .1, 0], fov: 36, fill: .68, tall: .72, slide: [0, .045], upright: { fill: 1.16, slide: [0, -.01] } },
  { at: .8, eye: [-11.6, 1.1, 8.4], look: [-1, -.2, 0], fov: 40, ...free },
  { at: STOPS.cloud, eye: [-10.6, -1.15, 3.6], look: [-3, -.5, .6], fov: 46, ...free },
  { at: 1.8, eye: [-7.6, .75, .9], look: [-.6, .4, .2], fov: 42, ...free, upright: { fov: 56 } },
  // from the side, over the empty squares, so nothing stands between the camera and the two rooks
  { at: STOPS.capture, eye: [-4.7, 1.45, -.35], look: [-.5, .62, .3], fov: 34, ...free, upright: { eye: [-5.6, 1.7, -.4], fov: 50 } },
  { at: STOPS.themes, eye: [-3.9, 1.0, 1.55], look: [-.5, .62, .35], fov: 33, ...free, upright: { eye: [-5.2, 1.3, 1.6], fov: 50 } },
  { at: STOPS.covered, eye: [-4.6, 2.4, 6.4], look: [0, .3, 0], fov: 36, ...free },
]
type Key = Pose & { at: number; rest: boolean }

export function tourOf(aspect: number, theme: ThemeName): Key[] {
  const last = viewOf('end', aspect, theme)
  return [
    ...KEYS.map(({ at, rest = false, ...spec }) => ({ ...fit(aspect < 1.15 ? { ...spec, ...spec.upright } : spec, aspect), at, rest })),
    { ...last, eye: last.eye.clone().multiplyScalar(1.25), at: STOPS.leaving, rest: false },
    { ...last, at: STOPS.end, rest: true },
  ]
}

const mix = (keys: Key[], i: number, k: number, read: (p: Key) => number) => {
  const a = keys[i], b = keys[i + 1], span = b.at - a.at
  const lean = (n: number) => (keys[n].rest || !keys[n - 1] || !keys[n + 1] ? 0 : (read(keys[n + 1]) - read(keys[n - 1])) / (keys[n + 1].at - keys[n - 1].at))
  const k2 = k * k, k3 = k2 * k
  return (2 * k3 - 3 * k2 + 1) * read(a) + (k3 - 2 * k2 + k) * span * lean(i) + (3 * k2 - 2 * k3) * read(b) + (k3 - k2) * span * lean(i + 1)
}
const READ = { ex: (p: Key) => p.eye.x, ey: (p: Key) => p.eye.y, ez: (p: Key) => p.eye.z, lx: (p: Key) => p.look.x, ly: (p: Key) => p.look.y, lz: (p: Key) => p.look.z, fov: (p: Key) => p.fov, sx: (p: Key) => p.slide[0], sy: (p: Key) => p.slide[1] }

/* Writes the camera's place at a point of the scroll into `out`. `still`: go from stop to stop without flying. */
export function placeAt(keys: Key[], at: number, still: boolean, out: Pose) {
  at = THREE.MathUtils.clamp(at, 0, STOPS.end)
  let i = keys.length - 2
  while (i > 0 && keys[i].at > at) i--
  if (still) {
    const { cloud, capture, covered, themes } = STOPS, stop = at < cloud ? 0 : at < covered ? capture : STOPS.end
    const key = keys.find((k) => k.at === (stop === capture && at > themes ? themes : stop))!
    out.eye.copy(key.eye); out.look.copy(key.look); out.fov = key.fov; out.slide[0] = key.slide[0]; out.slide[1] = key.slide[1]
    return
  }
  const k = (at - keys[i].at) / (keys[i + 1].at - keys[i].at), go = (read: (p: Key) => number) => mix(keys, i, k, read)
  out.eye.set(go(READ.ex), go(READ.ey), go(READ.ez)); out.look.set(go(READ.lx), go(READ.ly), go(READ.lz))
  out.fov = go(READ.fov); out.slide[0] = go(READ.sx); out.slide[1] = go(READ.sy)
}
