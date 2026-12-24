import * as THREE from 'three'
import type { Kind, PlayedMove, Square } from '@/core/types'
import { calm } from '../calm'
import { placeX, placeZ } from '../squares'

export const NAMES: Record<Kind, string> = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }
export const RADIUS: Record<Kind, number> = { p: .315, r: .36, n: .36, b: .345, q: .385, k: .395 }
const HEIGHT: Record<Kind, number> = { p: .95, r: 1.1, n: 1.3, b: 1.34, q: 1.57, k: 1.76 }
const REST = .0006, HELD = .07, LEAN = .10

export type Piece = {
  kind: Kind; white: boolean; mesh: THREE.Mesh
  yaw: number
  lift: number             // height above the stone, before any flight
  standIn: Piece | null    // a promoted piece waits for its pawn to arrive
}
type Push = { x: number; z: number }
type Flight = {
  t: number; time: number; x0: number; z0: number; y0: number; x: number; z: number; run: number; leap: number
  hit: ((push: Push) => void) | null
  land: (() => void) | null
}

/* The 32 pieces as things on a table. It is told what happened and catches up; it never decides anything. */
export class PieceSet {
  readonly white = new THREE.Group()
  readonly black = new THREE.Group()
  readonly at = new Map<Square, Piece>()
  onShatter: (shape: THREE.BufferGeometry, white: boolean, place: THREE.Vector3, push: Push) => void = () => {}
  private moving = new Map<Piece, Flight>()
  private held: Piece | null = null
  private restless = true
  private axis = new THREE.Vector3()
  private tilt = new THREE.Quaternion()
  private probe = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16))

  constructor(private shapes: Record<string, THREE.BufferGeometry>, private glass: THREE.Material, private obsidian: THREE.Material) {
    this.white.name = 'glass'; this.black.name = 'obsidian'
  }

  get busy() { return this.moving.size > 0 }

  useGlass(glass: THREE.Material) {
    this.glass = glass
    for (const m of this.white.children) (m as THREE.Mesh).material = glass
  }

  setPosition(fen: string) {
    this.white.clear(); this.black.clear(); this.at.clear(); this.moving.clear(); this.held = null
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let file = 0
      for (const ch of row) {
        if (/\d/.test(ch)) { file += +ch; continue }
        const kind = ch.toLowerCase() as Kind, square = ('abcdefgh'[file++] + (8 - r)) as Square
        const piece = this.make(kind, ch !== kind, square)
        this.at.set(square, piece); this.show(piece)
      }
    })
    this.restless = true
  }

  /* The new position is recorded at once; the pieces then catch up. */
  play(move: PlayedMove) {
    this.hold(null)
    const { at } = this, mover = at.get(move.from)!
    const taken = move.captured ? at.get(move.captured.on)! : null
    if (move.captured) at.delete(move.captured.on)
    at.delete(move.from)
    at.set(move.to, mover)
    let land: Flight['land'] = null
    if (move.promotion) {
      const promoted = this.make(move.promotion, mover.white, move.to)
      promoted.standIn = mover
      at.set(move.to, promoted)
      land = () => { this.hide(mover); promoted.standIn = null; this.show(promoted) }
    }
    this.fly(mover, move.to, mover.kind === 'n' ? 1.45 : .14, taken && ((push) => this.shatter(taken, push)), land)
    if (move.castle) {
      const rook = at.get(move.castle.from)!
      at.delete(move.castle.from)
      at.set(move.castle.to, rook)
      this.fly(rook, move.castle.to, 2.05, null, null)      // the rook hops over its king
    }
  }

  /* Lifts the chosen piece a finger's width off the stone. */
  hold(square: Square | null) {
    this.held = square ? this.at.get(square) ?? null : null
    this.restless = true
  }

  /* Returns true while anything that casts a shadow may have moved. */
  update(dt: number): boolean {
    if (!this.moving.size && !this.restless) return false
    this.restless = false
    for (const p of this.at.values()) {
      const want = p === this.held ? HELD : 0, gap = want - p.lift
      if (!gap || this.moving.has(p)) continue
      p.lift = Math.abs(gap) < .001 ? want : p.lift + gap * Math.min(1, dt * 14)
      p.mesh.position.y = REST + p.lift
      if (p.lift !== want) this.restless = true
    }
    for (const [p, f] of this.moving) {
      f.t = Math.min(1, f.t + dt / f.time)
      const k = f.t < .5 ? 4 * f.t ** 3 : 1 - (2 - 2 * f.t) ** 3 / 2, { mesh } = p
      mesh.position.set(f.x0 + (f.x - f.x0) * k, REST + f.y0 * (1 - k) + f.leap * 4 * k * (1 - k), f.z0 + (f.z - f.z0) * k)
      // it leans into the move, then rocks back as it slows
      this.axis.set((f.z - f.z0) / f.run, 0, -(f.x - f.x0) / f.run)
      mesh.quaternion.setFromAxisAngle(this.axis, Math.sin(f.t * Math.PI * 2) * LEAN * Math.min(1, f.run / 3))
      mesh.quaternion.multiply(this.tilt.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw))
      if (f.hit && f.run * (1 - k) < .6) this.strike(f)
      if (f.t === 1) { p.lift = 0; mesh.position.y = REST; this.finish(p, f) }
    }
    return true
  }

  /* Every piece the ray goes through, nearest first. Each is two plain cylinders: a wide foot and a slimmer body. */
  pick(ray: THREE.Raycaster): Square[] {
    const found: { square: Square; far: number }[] = []
    for (const [square, { kind }] of this.at) {
      let far = Infinity
      for (const [r, h] of [[RADIUS[kind], .3], [RADIUS[kind] * .62, HEIGHT[kind]]]) {
        this.probe.matrixWorld.makeScale(r, h, r).setPosition(placeX(square), h / 2, placeZ(square))
        far = Math.min(far, ray.intersectObject(this.probe, false)[0]?.distance ?? Infinity)
      }
      if (far < Infinity) found.push({ square, far })
    }
    return found.sort((a, b) => a.far - b.far).map((f) => f.square)
  }

  /* What stands where, for checking against the rules: { e2: 'P', ... } */
  layout(): Record<string, string> {
    return Object.fromEntries([...this.at].map(([square, p]) => [square, p.white ? p.kind.toUpperCase() : p.kind]))
  }

  private make(kind: Kind, white: boolean, square: Square): Piece {
    const mesh = new THREE.Mesh(this.shapes[NAMES[kind]], white ? this.glass : this.obsidian)
    mesh.name = `${white ? 'white' : 'black'} ${NAMES[kind]}`
    mesh.castShadow = !white
    // knights face the other side, turned a little so the head reads from the seat
    const yaw = kind === 'n' ? (white ? .75 : -2.2) : kind === 'b' ? -.7 : 0
    mesh.rotation.y = yaw
    mesh.position.set(placeX(square), REST, placeZ(square))
    const piece: Piece = { kind, white, mesh, yaw, lift: 0, standIn: null }
    mesh.userData.piece = piece
    return piece
  }
  private show(p: Piece) { (p.white ? this.white : this.black).add(p.mesh); this.restless = true }
  private hide(p: Piece) { p.mesh.removeFromParent(); this.restless = true }

  private fly(p: Piece, to: Square, leap: number, hit: Flight['hit'], land: Flight['land']) {
    // moved again before landing: finish what the first flight was going to do
    const before = this.moving.get(p)
    if (before) this.finish(p, before)
    if (p.standIn) this.arrive(p.standIn)
    const from = p.mesh.position, x = placeX(to), z = placeZ(to), run = Math.hypot(x - from.x, z - from.z) || .001
    const quiet = calm()
    this.moving.set(p, { t: 0, time: quiet ? .01 : .40 + run * .07 + (leap > 1 ? .2 : 0), x0: from.x, z0: from.z, y0: from.y - REST, x, z, run, leap, hit, land })
  }
  private strike(f: Flight) {
    const { hit } = f
    f.hit = null
    hit?.({ x: (f.x - f.x0) / f.run, z: (f.z - f.z0) / f.run })
  }
  private finish(p: Piece, f: Flight) {
    this.moving.delete(p)
    this.strike(f)
    f.land?.()
  }
  private arrive(p: Piece) {
    const f = this.moving.get(p)
    if (f) this.finish(p, f)
  }
  private shatter(p: Piece, push: Push) {
    if (p.standIn) this.arrive(p.standIn)       // taken before its pawn had even landed
    const f = this.moving.get(p)
    if (f) this.finish(p, f)
    this.hide(p)
    if (!calm()) this.onShatter(p.mesh.geometry, p.white, p.mesh.position, push)
  }
}
