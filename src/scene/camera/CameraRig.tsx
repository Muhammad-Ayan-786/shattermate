import { useEffect, useMemo, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as Controls } from 'three-stdlib'
import { STOPS, tour } from '@/stores/tour'
import { useShownTheme, useView } from '@/stores/view'
import { calm } from '../calm'
import { shake } from '../shake'
import { lowestTilt, turnLimits, zoomStep } from './limits'
import { placeAt, tourOf } from './tour'
import { poseFor, type Pose } from './views'

type Flight = { t: number; time: number; a0: number; a1: number; r0: number; r1: number; y0: number; y1: number; eye1: THREE.Vector3; look0: THREE.Vector3; look1: THREE.Vector3; fov0: number; fov1: number; lift: number; slide0: Pose['slide']; slide1: Pose['slide'] }
const PLAYED = new Set(['seat', 'low', 'close', 'above']), ANY: [number, number] = [-Infinity, Infinity]
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/* Orbit and zoom by hand, and smooth arcs round the board when the view or the player changes. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const aspect = useThree((s) => s.size.width / s.size.height || 1)        // a window without height has no shape
  const { view, side, asked, free } = useView(), theme = useShownTheme()
  const path = useMemo(() => tourOf(aspect), [aspect]), goal = useRef<Pose>({ eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 38, slide: [0, 0] }), jump = useRef(true)
  const slide = useRef<Pose['slide']>([0, 0]), swayed = useRef(0)      // how far the picture is slid aside, and how far the menu has drifted
  const zoom = useRef<number | null>(null)        // the distance the wheel has asked for
  const controls = useRef<Controls>(null), flight = useRef<Flight | null>(null), before = useRef({ side, asked, aspect: 0 })

  useEffect(() => {
    const c = controls.current!
    zoom.current = null
    const placed = before.current.aspect !== aspect        // first picture, or the window changed shape
    const turned = before.current.side !== side
    // the next player keeps the angle and distance in use now, seen from their own side
    const now = flight.current ? { eye: flight.current.eye1, look: flight.current.look1, fov: flight.current.fov1, slide: flight.current.slide1 } : { eye: camera.position, look: c.target, fov: camera.fov, slide: slide.current }
    // (unless a swing was stopped by hand halfway, which would leave everyone on the wrong side from then on)
    const seated = now.eye.z > 0 === (before.current.side === 'w')
    const keep = turned && !placed && seated && before.current.asked === asked
    const over = (p: THREE.Vector3) => new THREE.Vector3(-p.x, p.y, -p.z)
    const to = keep ? { eye: over(now.eye), look: over(now.look), fov: now.fov, slide: now.slide } : poseFor(view, side, aspect, theme)
    before.current = { side, asked, aspect }
    if (view === 'tour') { flight.current = null; jump.current ||= placed; return }        // scrolling moves the camera
    if (placed || view === 'clash') {
      flight.current = null; swayed.current = 0; slide.current = to.slide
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
      lift: Math.min(1, Math.abs(turn) / Math.PI) * 1.1,         // a wide swing passes over the corner of the board, not beside it
      eye1: to.eye, look0: c.target.clone(), look1: to.look, fov0: camera.fov, fov1: to.fov, slide0: slide.current, slide1: to.slide,
    }
    swayed.current = 0
  }, [view, side, asked, aspect, camera, theme])

  // looking round by hand stops the camera's own movement; a plain click does not
  const dom = useThree((s) => s.gl.domElement)
  useEffect(() => {
    let held: [number, number] | null = null
    const down = (e: PointerEvent) => { held = [e.clientX, e.clientY] }
    const up = () => { held = null }
    const move = (e: PointerEvent) => { if (held && Math.hypot(e.clientX - held[0], e.clientY - held[1]) > 8) flight.current = null }
    // the wheel sets how close to come, and the camera glides there. Heard before the controls, which would jump
    const wheel = (e: WheelEvent) => {
      const c = controls.current
      if (!c?.enabled) return
      e.preventDefault(); e.stopPropagation(); flight.current = null
      const now = camera.position.distanceTo(c.target)
      zoom.current = THREE.MathUtils.clamp((zoom.current ?? now) * zoomStep(e), c.minDistance, c.maxDistance)
    }
    const box = dom.parentElement!
    dom.addEventListener('pointerdown', down); dom.addEventListener('pointermove', move); box.addEventListener('wheel', wheel, { passive: false, capture: true })
    addEventListener('pointerup', up)
    return () => { dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointermove', move); box.removeEventListener('wheel', wheel, { capture: true }); removeEventListener('pointerup', up) }
  }, [dom, camera])

  // in a replay the camera also flies: W A S D along the board, E and Q up and down
  const keys = useRef(new Set<string>()), way = useRef(new THREE.Vector3()), ahead = useRef(new THREE.Vector3())
  useEffect(() => {
    if (!free) return
    const held = keys.current
    const down = (e: KeyboardEvent) => { if (/^Key[WASDEQ]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) { held.add(e.code); flight.current = null } }
    const up = (e: KeyboardEvent) => { held.delete(e.code) }, drop = () => held.clear()
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', drop)
    return () => { held.clear(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', drop) }
  }, [free])
  const fly = (dt: number) => {
    const held = keys.current, c = controls.current!, push = (a: string, b: string) => +held.has(a) - +held.has(b), f = ahead.current, w = way.current
    if (!held.size) return
    f.subVectors(c.target, camera.position).setY(0).normalize()
    w.set(0, 0, 0).addScaledVector(f, push('KeyW', 'KeyS')).add(f.set(-f.z, 0, f.x).multiplyScalar(push('KeyD', 'KeyA')))
    w.y = push('KeyE', 'KeyQ')
    camera.position.addScaledVector(w, dt * 6); c.target.addScaledVector(w, dt * 6)
  }
  /* Never far from the board, and never under it. */
  const stay = () => {
    const c = controls.current!, w = way.current.copy(c.target)
    w.set(THREE.MathUtils.clamp(w.x, -14, 14), THREE.MathUtils.clamp(w.y, -.5, 9), THREE.MathUtils.clamp(w.z, -14, 14)).sub(c.target)
    c.target.add(w); camera.position.x += w.x; camera.position.z += w.z
    camera.position.y = THREE.MathUtils.clamp(camera.position.y, .35, 24)
  }

  /* The camera glides to the distance the wheel asked for, and stays above the board and on the player's own side. */
  const hold = (dt: number) => {
    const c = controls.current!, arm = way.current.subVectors(camera.position, c.target)
    let far = arm.length()
    if (zoom.current !== null) {
      const next = far + (zoom.current - far) * (1 - Math.exp(-dt * 7.5))
      if (Math.abs(zoom.current - next) < .004) zoom.current = null
      // coming close, the camera looks up from the stone to the pieces
      if (!free) c.target.y += (THREE.MathUtils.lerp(.8, -.4, THREE.MathUtils.smoothstep(next, 5, 13)) - c.target.y) * (1 - Math.exp(-dt * 5))
      camera.position.copy(c.target).addScaledVector(arm, next / far); far = next
    }
    if (free) return
    c.maxPolarAngle = lowestTilt(c.target, far, Math.atan2(arm.x, arm.z))
    const [from, to] = PLAYED.has(view) ? turnLimits(side) : ANY
    c.minAzimuthAngle = from; c.maxAzimuthAngle = to
  }
  const loose = () => { const c = controls.current!; c.maxPolarAngle = 1.5; [c.minAzimuthAngle, c.maxAzimuthAngle] = ANY }

  /* The picture slides aside to make room for text, and slides a little when it shakes. The camera itself does not move for either. */
  const place = (dt: number, time: number) => {
    let [x, y] = slide.current
    if (shake.now > .01) {
      shake.now *= Math.exp(-dt * 7)
      x += Math.sin(time * 71) * shake.now * .009 / camera.aspect; y += Math.sin(time * 83 + 1) * shake.now * .009
    } else shake.now = 0
    const { clientWidth: w, clientHeight: h } = dom
    if (x || y) camera.setViewOffset(w, h, -x * w, -y * h, w, h)
    else if (camera.view?.enabled) camera.clearViewOffset()
  }

  const lean = useRef({ x: 0, y: 0 })
  /* On the landing page the camera follows the film. At rest it drifts, and leans a little with the pointer. */
  const follow = (dt: number, time: number) => {
    const g = goal.current, c = controls.current!, still = calm(), k = jump.current || still ? 1 : 1 - Math.exp(-dt * 9)
    placeAt(path, tour.at, still, g)
    if (!still) {
      const arm = way.current.subVectors(g.eye, g.look), far = arm.length(), l = lean.current, s = 1 - Math.exp(-dt * 3), near = Math.abs(tour.at - STOPS.capture) < .06
      l.x += (tour.x - l.x) * s; l.y += (tour.y - l.y) * s
      // round the breaking pieces it keeps turning, slower and slower
      arm.applyAxisAngle(camera.up, Math.sin(time * .16) * .035 - l.x * .05 + (near ? (1 - Math.exp(-tour.rest * .22)) * .5 : 0))
      g.eye.addVectors(g.look, arm); g.eye.y = Math.max(g.eye.y + l.y * far * .02, tour.at > 2.2 && tour.at < 2.7 ? -9 : .5)
    }
    jump.current = false
    camera.position.lerp(g.eye, k); c.target.lerp(g.look, k)
    camera.fov += (g.fov - camera.fov) * k
    slide.current = [slide.current[0] + (g.slide[0] - slide.current[0]) * k, slide.current[1] + (g.slide[1] - slide.current[1]) * k]
    camera.lookAt(c.target)
    camera.updateProjectionMatrix()
  }

  useFrame(({ clock }, dt) => {
    if (view === 'tour') { follow(Math.min(dt, .05), clock.elapsedTime); place(dt, clock.elapsedTime); return }
    const f = flight.current
    if (view === 'clash' && !calm()) {                         // the opening: the camera creeps closer to the two kings
      camera.position.lerp(controls.current!.target, Math.min(dt, .05) * .05); camera.lookAt(controls.current!.target)
    }
    if (!f) {
      hold(Math.min(dt, .05))
      if (free) { fly(Math.min(dt, .05)); stay() }
      if (view === 'menu' && !calm()) {                       // the menu's board drifts slowly from side to side
        swayed.current += Math.min(dt, .05)
        camera.position.applyAxisAngle(camera.up, Math.cos(swayed.current * .11) * .11 * .30 * Math.min(dt, .05))
      }
      place(dt, clock.elapsedTime)
      return
    }
    loose()
    f.t = Math.min(1, f.t + Math.min(dt, .05) / f.time)
    const k = ease(f.t), a = f.a0 + (f.a1 - f.a0) * k, r = f.r0 + (f.r1 - f.r0) * k
    camera.position.set(Math.sin(a) * r, f.y0 + (f.y1 - f.y0) * k + Math.sin(k * Math.PI) * f.lift, Math.cos(a) * r)
    controls.current!.target.lerpVectors(f.look0, f.look1, k)
    camera.fov = f.fov0 + (f.fov1 - f.fov0) * k
    slide.current = [f.slide0[0] + (f.slide1[0] - f.slide0[0]) * k, f.slide0[1] + (f.slide1[1] - f.slide0[1]) * k]
    camera.updateProjectionMatrix()
    place(dt, clock.elapsedTime)
    if (f.t === 1) flight.current = null
  }, -2)

  return <OrbitControls ref={controls} enabled={view !== 'tour' && view !== 'clash'} enablePan={free} screenSpacePanning={false} dampingFactor={.06} minDistance={free ? 1.4 : 3.6} maxDistance={46} minPolarAngle={.12} maxPolarAngle={1.5} />
}
