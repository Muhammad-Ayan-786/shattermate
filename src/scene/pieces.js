import * as THREE from 'three'
import { SUN } from './sky.js'
import { buildShards } from './shards.js'
import { toPlace } from './squares.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const NAMES = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }
const HEIGHT = { p: .95, r: 1.1, n: 1.3, b: 1.34, q: 1.57, k: 1.76 }
const RADIUS = { p: .315, r: .36, n: .36, b: .345, q: .385, k: .395 }
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'

export function buildMaterials() {
  const crystal = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.02, metalness: 0, transmission: 1, ior: 1.5, thickness: 0.42,
    attenuationColor: new THREE.Color('#f3e8d0'), attenuationDistance: 6,
    specularIntensity: 1, envMapIntensity: 1.3, side: THREE.DoubleSide,
  })
  // Solid glass bends light twice. The stock material only bends it once, so the light that
  // bounces off the far wall is added here: that is what draws the bright and dark bands.
  crystal.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      #ifdef ENVMAP_TYPE_PMREM
      {
        vec3 V = normalize(vViewPosition);
        float edge = 1.0 - clamp(abs(dot(V, normal)), 0.0, 1.0);
        vec3 into = refract(-V, normal, 1.0 / 1.5);
        vec3 wall = normalize(normal * vec3(-1.0, .55, 1.0) + vec3(0.0, .12, 0.0));
        vec3 bounce = transformDirectionByInverseViewMatrix(reflect(into, wall), viewMatrix);
        vec3 through = transformDirectionByInverseViewMatrix(refract(into, normal, 1.18), viewMatrix);
        vec3 inner = textureLod(envMap, envMapRotation * bounce, roughnessToMip(.04)).rgb * .62
                   + textureLod(envMap, envMapRotation * through, roughnessToMip(.04)).rgb * .38;
        inner = inner * inner * 1.7 + inner * .20;   // cut glass is bright or dark, seldom grey
        float band = smoothstep(.10, .62, edge);
        outgoingLight *= mix(1.0, .42, band * (1.0 - smoothstep(.80, 1.0, edge)));
        outgoingLight += inner * vec3(1.0, .985, .95) * (.10 + 1.0 * band) * envMapIntensity;
        // a breath of frost in the glass, so white pieces read as white on the dark squares
        float above = smoothstep(.18, .80, transformDirectionByInverseViewMatrix(V, viewMatrix).y);
        outgoingLight += vec3(.026, .025, .022) * (1.0 + 4.4 * above) * (.55 + .45 * transformDirectionByInverseViewMatrix(normal, viewMatrix).y);
      }
      #endif
      #include <opaque_fragment>`)
  }
  const obsidian = new THREE.MeshPhysicalMaterial({
    color: '#050506', roughness: 0.09, metalness: 0, ior: 1.6, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25,
  })
  // lighter stand-ins, only ever seen upside down in the polished board
  const crystalMirror = new THREE.MeshStandardMaterial({
    color: '#b9ae98', roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.5, envMapIntensity: 1.1,
  })
  const obsidianMirror = new THREE.MeshStandardMaterial({ color: '#070708', roughness: 0.12, envMapIntensity: 1.1 })
  return { crystal, obsidian, crystalMirror, obsidianMirror }
}

function decal(draw) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  draw(c.getContext('2d'))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export async function loadPieces(url = `${import.meta.env.BASE_URL}models/pieces.glb`) {
  const gltf = await new GLTFLoader().loadAsync(url)
  const shapes = {}
  gltf.scene.traverse((o) => { if (o.isMesh) shapes[o.name] = o.geometry })
  const mats = buildMaterials()
  const group = new THREE.Group()
  group.name = 'pieces'

  // shade and gathered light stop at the edge of the board
  const edges = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => new THREE.Plane(new THREE.Vector3(x, 0, z), 3.985))
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const contact = new THREE.MeshBasicMaterial({
    map: decal((g) => {
      const r = g.createRadialGradient(64, 64, 20, 64, 64, 64)
      r.addColorStop(0, 'rgba(0,0,0,.92)'); r.addColorStop(.55, 'rgba(0,0,0,.62)'); r.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = r; g.fillRect(0, 0, 128, 128)
    }), transparent: true, depthWrite: false, toneMapped: false, clippingPlanes: edges,
  })
  // light gathered by the crystal and thrown away from the sun
  const caustic = new THREE.MeshBasicMaterial({
    map: decal((g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128)
      g.globalCompositeOperation = 'lighter'
      const glow = (x, y, a, b, c) => { g.save(); g.translate(x, y); g.scale(a, b); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, c); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore() }
      glow(56, 64, 52, 26, 'rgba(190,140,70,.75)'); glow(60, 64, 34, 15, 'rgba(255,215,150,.5)'); glow(34, 64, 16, 22, 'rgba(255,205,130,.6)')
    }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32, clippingPlanes: edges,
  })

  const shards = buildShards(mats.obsidian)
  const at = new Map()        // square -> the piece standing on it
  const moving = new Map()    // piece -> its flight
  let history = []

  function make(kind, white, square) {
    const mesh = new THREE.Mesh(shapes[NAMES[kind]], white ? mats.crystal : mats.obsidian)
    mesh.userData.mirrorMaterial = white ? mats.crystalMirror : mats.obsidianMirror
    mesh.name = `${white ? 'white' : 'black'} ${NAMES[kind]}`
    mesh.castShadow = !white
    // knights face the other side, turned a little so the head reads from the camera
    if (kind === 'n') mesh.rotation.y = white ? 0.75 : -2.2
    if (kind === 'b') mesh.rotation.y = -0.7
    const root = new THREE.Group()
    const { x, z } = toPlace(square)
    root.position.set(x, 0.0006, z)
    root.add(mesh)
    const size = RADIUS[kind] * (white ? 2.35 : 2.75)
    const shade = new THREE.Mesh(plane, contact)
    shade.scale.set(size, 1, size)
    shade.position.y = 0.001
    shade.renderOrder = 1
    root.add(shade)
    if (white) {
      const light = new THREE.Mesh(plane, caustic)
      light.scale.set(1.5, 1, 1.0)
      light.rotation.y = -Math.atan2(SUN.z, SUN.x)
      light.position.set(-SUN.x * 0.74, 0.0015, -SUN.z * 0.74)
      light.renderOrder = 2
      root.add(light)
    }
    group.add(root)
    return { kind, white, root, mesh }
  }

  function setPosition(fen = START) {
    group.clear(); at.clear(); moving.clear(); history = []
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let file = 0
      for (const ch of row) {
        if (/\d/.test(ch)) { file += +ch; continue }
        const kind = ch.toLowerCase(), square = 'abcdefgh'[file++] + (8 - r)
        at.set(square, make(kind, ch !== kind, square))
      }
    })
  }

  // slides skim the stone; knights leap; a castling rook hops over its king
  function fly(piece, square, leap = 0.09, events = {}) {
    const { x, z } = toPlace(square), from = piece.root.position
    const run = Math.hypot(x - from.x, z - from.z)
    // moved again before landing: finish what the first flight was going to do
    const before = moving.get(piece)
    before?.hit?.({ x: 0, z: 0 })
    before?.land?.()
    moving.set(piece, { t: 0, time: 0.34 + run * 0.065 + (leap > 1 ? 0.16 : 0), x0: from.x, z0: from.z, y0: piece.mesh.position.y, x, z, run, leap, ...events })
  }
  const shatter = (piece, push) => {
    if (!piece.root.parent) return
    group.remove(piece.root)
    shards.burst(shapes[NAMES[piece.kind]], piece.white, piece.root.position, push)
  }

  /* move: a verbose move from chess.js. The new position is recorded at once; the pieces then catch up. */
  function play(move) {
    const mover = at.get(move.from), done = { mover, from: move.from, to: move.to }
    if (move.captured) {
      done.takenOn = move.isEnPassant() ? move.to[0] + move.from[1] : move.to
      done.taken = at.get(done.takenOn)
      at.delete(done.takenOn)
    }
    at.delete(move.from)
    at.set(move.to, mover)
    if (move.promotion) {
      done.promoted = make(move.promotion, mover.white, move.to)
      done.promoted.root.visible = false
      at.set(move.to, done.promoted)
    }
    fly(mover, move.to, mover.kind === 'n' ? 1.45 : 0.09, {
      hit: done.taken && ((push) => shatter(done.taken, push)),
      land: done.promoted && (() => { mover.root.visible = false; done.promoted.root.visible = true }),
    })
    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      const rank = move.from[1], short = move.isKingsideCastle()
      done.rookFrom = (short ? 'h' : 'a') + rank
      done.rookTo = (short ? 'f' : 'd') + rank
      done.rook = at.get(done.rookFrom)
      at.delete(done.rookFrom)
      at.set(done.rookTo, done.rook)
      fly(done.rook, done.rookTo, 2.05)
    }
    history.push(done)
  }

  function takeBack() {
    const done = history.pop()
    if (!done) return
    moving.delete(done.mover)      // whatever it was about to do no longer happens
    if (done.promoted) { group.remove(done.promoted.root); moving.delete(done.promoted); done.mover.root.visible = true }
    at.delete(done.to)
    at.set(done.from, done.mover)
    if (done.taken) { group.add(done.taken.root); at.set(done.takenOn, done.taken) }
    fly(done.mover, done.from, done.mover.kind === 'n' ? 1.45 : 0.09)
    if (done.rook) {
      at.delete(done.rookTo)
      at.set(done.rookFrom, done.rook)
      fly(done.rook, done.rookFrom, 2.05)
    }
  }

  /* Returns true while something that casts a shadow may have moved. */
  function update(dt) {
    shards.update(dt)
    if (!moving.size) return false
    for (const [piece, f] of moving) {
      f.t = Math.min(1, f.t + dt / f.time)
      const k = f.t < .5 ? 4 * f.t ** 3 : 1 - (2 - 2 * f.t) ** 3 / 2
      piece.root.position.x = f.x0 + (f.x - f.x0) * k
      piece.root.position.z = f.z0 + (f.z - f.z0) * k
      piece.mesh.position.y = f.y0 * (1 - k) + f.leap * 4 * k * (1 - k)
      if (f.hit && f.run * (1 - k) < 0.6) {
        f.hit({ x: (f.x - f.x0) / f.run, z: (f.z - f.z0) / f.run })
        f.hit = null
      }
      if (f.t === 1) { piece.mesh.position.y = 0; moving.delete(piece); f.land?.() }
    }
    return true
  }

  // picking uses two plain cylinders per piece: a wide foot and a slimmer body
  const probe = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16))
  function pick(raycaster) {
    let best = null, near = Infinity
    for (const [square, { kind }] of at) {
      const { x, z } = toPlace(square)
      for (const [r, h] of [[RADIUS[kind], 0.3], [RADIUS[kind] * 0.62, HEIGHT[kind]]]) {
        probe.matrixWorld.makeScale(r, h, r).setPosition(x, h / 2, z)
        const hit = raycaster.intersectObject(probe, false)[0]
        if (hit && hit.distance < near) { near = hit.distance; best = square }
      }
    }
    return best
  }

  setPosition()
  return {
    group, mats, shards, setPosition, play, takeBack, update, pick,
    get busy() { return moving.size > 0 },
    /* what stands where, for checking against the rules: { e2: 'P', ... } */
    layout: () => Object.fromEntries([...at].map(([sq, p]) => [sq, p.white ? p.kind.toUpperCase() : p.kind])),
    pieceAt: (square) => at.get(square),
  }
}
