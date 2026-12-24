import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildEnvironment, SUN } from './sky.js'
import { buildBoard } from './board.js'
import { Mirror } from './mirror.js'
import { loadPieces } from './pieces.js'
import { buildClouds } from './clouds.js'
import { buildMarkers } from './markers.js'
import { toSquare } from './squares.js'

export const QUALITY = {
  low: { pixels: 1, clouds: 0.26, mirror: 0.35, glass: 0.4, backfaces: false },
  medium: { pixels: 1.25, clouds: 0.34, mirror: 0.5, glass: 0.55, backfaces: true },
  high: { pixels: 2, clouds: 0.5, mirror: 0.75, glass: 1, backfaces: true },
}

export const VIEWS = {
  board: { eye: [3.9, 8.0, 10.9], look: [0.05, -0.55, 0.35], fov: 38 },
  low: { eye: [6.7, 4.25, 9.8], look: [0.05, -0.55, 0], fov: 40 },   // the cinematic angle, kept for the title screen
  close: { eye: [1.75, 1.42, 6.9], look: [0.1, 0.72, 2.6], fov: 34 },
  above: { eye: [0, 13.2, 5.6], look: [0, 0, 0.25], fov: 38 },
}

export async function createScene(canvas, { quality = 'medium', view = 'board', still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true

  const scene = new THREE.Scene()
  scene.environment = buildEnvironment(renderer)
  scene.environmentIntensity = 1
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200)

  const sun = new THREE.DirectionalLight('#ffd9b4', 1.45)
  sun.position.copy(SUN).multiplyScalar(16).setY(6.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -6.2, right: 6.2, top: 6.2, bottom: -6.2, near: 2, far: 34 })
  sun.shadow.radius = 5
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.02
  const fill = new THREE.DirectionalLight('#cfdde0', 0.5)
  fill.position.set(5, 9, 9)
  scene.add(sun, fill)

  const mirror = new Mirror(512)
  const [pieces, clouds] = await Promise.all([loadPieces(), buildClouds()])
  const board = buildBoard(mirror)
  const markers = buildMarkers()
  scene.add(board, pieces.group, pieces.shards.group, markers.group, clouds.back, clouds.front)

  // sparks lifting off the ember glow
  const count = 46, seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const side = i % 4, along = Math.random() * 10 - 5, off = 4.1 + Math.random() * 1.6
    seeds.set([side < 2 ? along : side === 2 ? off : -off, side < 2 ? (side ? off : -off) : along, Math.random(), Math.random()], i * 4)
  }
  const sparkGeo = new THREE.BufferGeometry()
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  sparkGeo.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
  const sparks = new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, size: { value: 1 } },
    vertexShader: `attribute vec4 seed; uniform float time, size; varying float a;
      void main() { float k = fract(seed.z + time * (.018 + seed.w * .02));
        vec3 p = vec3(seed.x + sin(time * .3 + seed.w * 20.0) * .25, -.75 + k * 2.6, seed.y + cos(time * .24 + seed.z * 20.0) * .25);
        a = smoothstep(0.0, .15, k) * smoothstep(1.0, .35, k); vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = size * (.018 + seed.w * .022) / -mv.z; }`,
    fragmentShader: `varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.0;
      gl_FragColor = vec4(vec3(1.0, .30, .055) * 1.3, a * exp(-d * d * 4.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }))
  sparks.frustumCulled = false
  sparks.renderOrder = 1001
  scene.add(sparks)

  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.06, enablePan: false, minDistance: 3.2, maxDistance: 44, maxPolarAngle: 1.5, minPolarAngle: 0.12 })

  let q = QUALITY[quality] ?? QUALITY.medium
  const size = new THREE.Vector2()
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixels))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.getDrawingBufferSize(size)
    clouds.resize(size.x * q.clouds, size.y * q.clouds)
    mirror.resize(size.x * q.mirror, size.y * q.mirror)
    renderer.transmissionResolutionScale = q.glass
    pieces.mats.crystal.side = q.backfaces ? THREE.DoubleSide : THREE.FrontSide
    pieces.mats.crystal.needsUpdate = true
    sparks.material.uniforms.size.value = size.y / Math.tan((camera.fov * Math.PI) / 360)
  }

  let flight = null, side = 'w'
  const pose = (name) => {
    const v = VIEWS[name] ?? VIEWS.board
    const eye = new THREE.Vector3(...v.eye), look = new THREE.Vector3(...v.look)
    // on tall screens step back (and up) until the whole board fits across
    const whole = name === 'board' || name === 'above'
    const narrow = Math.max(1, (name === 'board' ? 1.34 : whole ? 0.98 : 0.86) / camera.aspect)
    eye.sub(look).multiplyScalar(whole ? narrow : Math.min(narrow, 1.7))
    if (name === 'board' && narrow > 1.3) {
      const far = eye.length() * .80
      eye.set(.06, .76, .65).multiplyScalar(far)
    }
    eye.add(look)
    if (side === 'b') for (const p of [eye, look]) p.set(-p.x, p.y, -p.z)
    return { eye, look, fov: v.fov }
  }
  function setView(name, instant = false) {
    const to = pose(name)
    if (instant) {
      camera.position.copy(to.eye); controls.target.copy(to.look); camera.fov = to.fov
      camera.updateProjectionMatrix(); controls.update(); flight = null
    } else flight = { t: 0, from: { eye: camera.position.clone(), look: controls.target.clone(), fov: camera.fov }, to }
  }
  /* Walk the camera round to the other player, keeping whatever angle and zoom is in use. */
  function turnTo(next, instant = false) {
    if (next === side) return
    side = next
    const now = flight?.to ?? { eye: camera.position.clone(), look: controls.target.clone(), fov: camera.fov }
    const over = (p) => new THREE.Vector3(-p.x, p.y, -p.z)
    const to = { eye: over(now.eye), look: over(now.look), fov: now.fov }
    if (instant) { flight = null; camera.position.copy(to.eye); controls.target.copy(to.look); controls.update() }
    else flight = { t: 0, round: true, from: { eye: camera.position.clone(), look: controls.target.clone(), fov: camera.fov }, to }
  }
  // looking around by hand stops the camera's own movement; a plain click does not
  let held = null
  canvas.addEventListener('pointerdown', (e) => { held = [e.clientX, e.clientY] })
  addEventListener('pointerup', () => { held = null })
  canvas.addEventListener('pointermove', (e) => { if (held && Math.hypot(e.clientX - held[0], e.clientY - held[1]) > 8) flight = null })
  canvas.addEventListener('wheel', () => { flight = null }, { passive: true })

  // which square is under the pointer: the piece touched, and the stone behind it
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), spot = new THREE.Vector3()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect()
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2)
    raycaster.setFromCamera(ndc, camera)
    const stone = raycaster.ray.intersectPlane(ground, spot)
    return { piece: pieces.pick(raycaster), stone: stone && toSquare(stone.x, stone.z) }
  }

  resize()
  setView(view, true)
  addEventListener('resize', resize)

  const clock = new THREE.Timer()
  let time = 0
  function frame(now) {
    clock.update(now)
    const dt = Math.min(clock.getDelta(), 0.05)
    if (!still) time += dt
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / 1.8)
      const k = flight.t < .5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2
      if (flight.round) {
        // half a turn about the board's centre, blending in any leftover from an earlier flight
        for (const [out, a, b] of [[camera.position, flight.from.eye, flight.to.eye], [controls.target, flight.from.look, flight.to.look]]) {
          const c = Math.cos(Math.PI * k), n = Math.sin(Math.PI * k)
          const x = a.x + (-b.x - a.x) * k, z = a.z + (-b.z - a.z) * k
          out.set(x * c - z * n, a.y + (b.y - a.y) * k, x * n + z * c)
        }
      } else {
        camera.position.lerpVectors(flight.from.eye, flight.to.eye, k)
        // travel around the board, never through it
        const flat = Math.hypot(camera.position.x, camera.position.z), want = THREE.MathUtils.lerp(Math.hypot(flight.from.eye.x, flight.from.eye.z), Math.hypot(flight.to.eye.x, flight.to.eye.z), k)
        camera.position.y += Math.max(0, want - flat) * .9
        controls.target.lerpVectors(flight.from.look, flight.to.look, k)
      }
      camera.fov = THREE.MathUtils.lerp(flight.from.fov, flight.to.fov, k)
      camera.updateProjectionMatrix()
      if (flight.t === 1) flight = null
    }
    controls.update()
    if (pieces.update(dt)) renderer.shadowMap.needsUpdate = true
    sparks.material.uniforms.time.value = time + 20
    clouds.render(renderer, camera, time)
    mirror.render(renderer, scene, camera, pieces.group)
    renderer.render(scene, camera)
  }
  // build every shader before the first picture is shown, so nothing stutters on arrival
  await renderer.compileAsync(scene, camera)
  frame(performance.now())
  renderer.setAnimationLoop(frame)

  return {
    renderer, scene, camera, controls, setView, turnTo, pick, frame, markers,
    parts: { clouds, mirror, pieces },
    get side() { return side },
    play(move) { pieces.play(move) },
    takeBack() { pieces.takeBack() },
    setPosition(fen) { pieces.setPosition(fen); renderer.shadowMap.needsUpdate = true },
    setQuality(name) { q = QUALITY[name] ?? q; resize() },
  }
}
