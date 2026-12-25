import * as THREE from 'three'
import type { Side } from '@/core/types'
import type { ThemeName } from '@/stores/settings'
import type { ViewName } from '@/stores/view'
import { THEMES } from '../themes/themes'

export type Pose = { eye: THREE.Vector3; look: THREE.Vector3; fov: number; slide: [number, number] }
export type ViewSpec = { eye: [number, number, number]; look: [number, number, number]; fov: number; fill: number; tall: number; slide?: [number, number]; upright?: Partial<ViewSpec> }

/* tall: the same for its height, frame included.
   slide: moves the finished picture right and down, as a share of the screen, to leave room for text
   upright: what changes on a screen taller than it is wide
   fill: how much of the picture's width the board may take (over 1 lets it run off the sides) */
const VIEWS: Record<Exclude<ViewName, 'tour'>, ViewSpec> = {
  seat: { eye: [0, 9.6, 8.8], look: [0, -.55, .42], fov: 38, fill: .90, tall: .84 },   // a player leaning in: high enough that no pawn hides the middle of the square behind it
  replay: { eye: [0, 9.2, 9.6], look: [0, -.4, .3], fov: 38, fill: .80, tall: .70, slide: [0, -.075], upright: { fill: .92, slide: [0, -.02] } },
  low: { eye: [7.2, 4.6, 8.6], look: [.15, -.55, .35], fov: 38, fill: .94, tall: .86 },
  close: { eye: [1.75, 1.42, 6.9], look: [.1, .72, 2.6], fov: 34, fill: 9, tall: 9 },
  above: { eye: [0, 14.2, 4.2], look: [0, 0, .12], fov: 38, fill: .94, tall: .84 },
  menu: { eye: [-7.4, 5.6, 9.4], look: [0, -.2, 0], fov: 36, fill: .60, tall: .80, slide: [.185, .02], upright: { fill: 1.18, slide: [0, -.13] } },
  setup: { eye: [-3.4, 2.5, 8.6], look: [-.4, .55, 1.6], fov: 34, fill: 9, tall: 9, slide: [-.17, .04], upright: { slide: [0, -.24] } },
  clash: { eye: [0, .72, 5.1], look: [0, .98, 0], fov: 32, fill: 9, tall: 9, upright: { eye: [0, 1.2, 8.2], look: [0, .9, 0], fov: 40 } },
  end: { eye: [4.6, 3.5, 10.6], look: [0, .2, 0], fov: 38, fill: 1.0, tall: .9, slide: [0, .17], upright: { fill: 1.1, slide: [0, .12] } },
}

const corner = new THREE.Vector3(), probe = new THREE.PerspectiveCamera()

/* A view as this theme and this shape of screen want it. The landing page flies by itself, so for it this is only where it lands. */
export function viewOf(asked: ViewName, aspect: number, theme: ThemeName): Pose {
  const name = asked === 'tour' ? 'end' : asked
  const own = THEMES[theme].views as Partial<Record<string, Partial<ViewSpec>>> | undefined, spec = { ...VIEWS[name], ...own?.[name] }, v = aspect < 1.15 ? { ...spec, ...spec.upright } : spec
  // a tall screen has height to spare, so look down more and show more of the board
  return fit(v, aspect, name === 'seat' && aspect < .9 ? (.9 - aspect) * 1.1 : 0)
}
export function poseFor(name: ViewName, side: Side, aspect: number, theme: ThemeName): Pose {
  const pose = viewOf(name, aspect, theme)
  if (side === 'b' && name !== 'tour') for (const p of [pose.eye, pose.look]) p.set(-p.x, p.y, -p.z)
  return pose
}

/* The camera's place, stepped back until the board fits the screen. */
export function fit(v: ViewSpec, aspect: number, raise = 0): Pose {
  const look = new THREE.Vector3(...v.look), arm = new THREE.Vector3(...v.eye).sub(look)
  if (raise) arm.setLength(1).add(new THREE.Vector3(0, raise, 0)).setLength(12.4)
  probe.fov = v.fov; probe.aspect = aspect; probe.updateProjectionMatrix()
  for (let i = 0; i < 60; i++) {
    probe.position.copy(look).add(arm); probe.lookAt(look); probe.updateMatrixWorld()
    let reach = 0, height = 0
    for (const x of [-4.8, 4.8]) for (const z of [-4.8, 4.8]) {
      reach = Math.max(reach, Math.abs(corner.set(x, 0, z).project(probe).x))
      height = Math.max(height, Math.abs(corner.set(x, -.9, z).project(probe).y))
    }
    if (reach <= v.fill && height <= v.tall) break
    arm.multiplyScalar(1.03)
  }
  return { eye: arm.add(look), look, fov: v.fov, slide: [...(v.slide ?? [0, 0])] }
}
