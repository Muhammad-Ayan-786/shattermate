import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as Controls } from 'three-stdlib'
import { useView } from '@/stores/view'
import { calm } from '../calm'
import { poseFor } from './views'

type Flight = { t: number; time: number; a0: number; a1: number; r0: number; r1: number; y0: number; y1: number; eye1: THREE.Vector3; look0: THREE.Vector3; look1: THREE.Vector3; fov0: number; fov1: number }
const ease = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

/* Orbit and zoom by hand, and smooth arcs round the board when the view or the player changes. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const aspect = useThree((s) => s.size.width / s.size.height)
  const { view, side, asked } = useView()
  const controls = useRef<Controls>(null), flight = useRef<Flight | null>(null), before = useRef({ side, asked, aspect: 0 })

  useEffect(() => {
    const c = controls.current!
    const placed = before.current.aspect !== aspect        // first picture, or the window changed shape
    const turned = before.current.side !== side
    // the next player keeps the angle and distance in use now, seen from their own side
    const now = flight.current ? { eye: flight.current.eye1, look: flight.current.look1, fov: flight.current.fov1 } : { eye: camera.position, look: c.target, fov: camera.fov }
    // (unless a swing was stopped by hand halfway, which would leave everyone on the wrong side from then on)
    const seated = now.eye.z > 0 === (before.current.side === 'w')
    const keep = turned && !placed && seated && before.current.asked === asked
    const over = (p: THREE.Vector3) => new THREE.Vector3(-p.x, p.y, -p.z)
    const to = keep ? { eye: over(now.eye), look: over(now.look), fov: now.fov } : poseFor(view, side, aspect)
    before.current = { side, asked, aspect }
    if (placed) {
      flight.current = null
      camera.position.copy(to.eye); c.target.copy(to.look); camera.fov = to.fov
      camera.updateProjectionMatrix(); c.update()
      return
    }
    const a0 = Math.atan2(camera.position.x, camera.position.z), a1 = Math.atan2(to.eye.x, to.eye.z)
    let turn = THREE.MathUtils.euclideanModulo(a1 - a0 + Math.PI, Math.PI * 2) - Math.PI
    if (turned && turn < -.1) turn += Math.PI * 2          // players always swap round the same way
    flight.current = {
      t: 0, time: calm() ? .01 : turned ? 2 : 1.6, a0, a1: a0 + turn,
      r0: Math.hypot(camera.position.x, camera.position.z), r1: Math.hypot(to.eye.x, to.eye.z), y0: camera.position.y, y1: to.eye.y,
      eye1: to.eye, look0: c.target.clone(), look1: to.look, fov0: camera.fov, fov1: to.fov,
    }
  }, [view, side, asked, aspect, camera])

  // looking round by hand stops the camera's own movement; a plain click does not
  const dom = useThree((s) => s.gl.domElement)
  useEffect(() => {
    let held: [number, number] | null = null
    const down = (e: PointerEvent) => { held = [e.clientX, e.clientY] }
    const up = () => { held = null }
    const move = (e: PointerEvent) => { if (held && Math.hypot(e.clientX - held[0], e.clientY - held[1]) > 8) flight.current = null }
    const wheel = () => { flight.current = null }
    dom.addEventListener('pointerdown', down); dom.addEventListener('pointermove', move); dom.addEventListener('wheel', wheel, { passive: true })
    addEventListener('pointerup', up)
    return () => { dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); dom.removeEventListener('wheel', wheel); removeEventListener('pointerup', up) }
  }, [dom])

  useFrame((_, dt) => {
    const f = flight.current
    if (!f) return
    f.t = Math.min(1, f.t + Math.min(dt, .05) / f.time)
    const k = ease(f.t), a = f.a0 + (f.a1 - f.a0) * k, r = f.r0 + (f.r1 - f.r0) * k
    camera.position.set(Math.sin(a) * r, f.y0 + (f.y1 - f.y0) * k, Math.cos(a) * r)
    controls.current!.target.lerpVectors(f.look0, f.look1, k)
    camera.fov = f.fov0 + (f.fov1 - f.fov0) * k
    camera.updateProjectionMatrix()
    if (f.t === 1) flight.current = null
  }, -2)

  return <OrbitControls ref={controls} enablePan={false} dampingFactor={.06} minDistance={3.2} maxDistance={46} minPolarAngle={.12} maxPolarAngle={1.5} />
}
