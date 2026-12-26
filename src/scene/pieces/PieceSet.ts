import * as THREE from 'three'
import type { Kind, PlayedMove, Square } from '@/core/types'
import { calm } from '../calm'
import { Chunks, type Push } from '../effects/Chunks'
import { wear } from '../passes'
import { placeX, placeZ } from '../squares'
import type { Crack } from './glass'

export const NAMES: Record<Kind, string> = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' }
export const RADIUS: Record<Kind, number> = { p: .315, r: .36, n: .36, b: .345, q: .385, k: .395 }
export const HEIGHT: Record<Kind, number> = { p: .95, r: 1.1, n: 1.3, b: 1.34, q: 1.57, k: 1.76 }
const REST = .0006, HELD = .07, LEAN = .10
const DRAWN_BACK = .16, RAISED = .12, REACH = .64          // the attacker's wind-up, and how far from the victim it stops
const SLOW = .2, BEAT = .5                                 // slow motion when a queen or rook breaks: how slow, how long
const GROW = .42

export type Piece = {
  kind: Kind; white: boolean; mesh: THREE.Mesh
  yaw: number
  lift: number             // height above the stone, before any flight
  standIn: Piece | null    // a promoted piece waits for its pawn to arrive
}
/* Seconds for each part of a move. A plain move is only 'go'; a capture draws back, lunges, holds while the cracks run, then settles. */
type Plan = { back: number; go: number; hold: number; settle: number; stop: number }      // stop: how much of the way the lunge covers
type Flight = {
  t: number; plan: Plan; x0: number; z0: number; y0: number; x: number; z: number; run: number; leap: number
  victim: Piece | null; aimed: boolean
  land: (() => void) | null
}
/* Moments the sounds, the shaking and the splinters follow. */
export type Moment = 'lift' | 'go' | 'land' | 'crack' | 'break' | 'promote' | 'fall'
export type Look = { plain: THREE.Material; cracked: THREE.Material }
const inOut = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

/* The 32 pieces as things on a table. It is told what happened and catches up; it never decides anything. */
export class PieceSet {
  readonly white = new THREE.Group()
  readonly black = new THREE.Group()
  readonly at = new Map<Square, Piece>()
  interrupt: ((fresh: boolean) => void) | null = null       // told before anything else touches the pieces, so the opening can let go
  onMoment: (what: Moment, piece: Piece, push: Push) => void = () => {}
  pace = 1                 // below 1 in slow motion; the splinters follow it too
  private moving = new Map<Piece, Flight>()
  private growing = new Map<Piece, { t: number; pawn: Piece }>()
  private falling: { king: Piece; t: number; x: number; z: number; far: number } | null = null
  private held: Piece | null = null
  private restless = true
  private slow = 0
  private warm = 4         // for the first frames two pieces wear the cracking look, so the first capture does not stutter
  private chunks: Chunks
  private axis = new THREE.Vector3()
  private tilt = new THREE.Quaternion()
  private probe = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16))

  constructor(private shapes: Record<string, THREE.BufferGeometry>, seeds: Record<string, number[]>, private glass: Look, private obsidian: Look, cracks: [Crack, Crack]) {
    this.white.name = 'glass'; this.black.name = 'obsidian'
    this.chunks = new Chunks(shapes, seeds, [this.white, this.black], cracks)
  }

  get busy() { return this.moving.size > 0 || this.growing.size > 0 }
  get capturing() { for (const f of this.moving.values()) if (f.victim) return true; return this.slow > 0 }

  useGlass(glass: Look) {
    const { plain } = this.glass
    this.glass = glass
    this.warm = 4
    for (const m of this.white.children as THREE.Mesh[]) wear(m, m.userData.look === plain ? glass.plain : glass.cracked)
  }

  setPosition(fen: string) {
    this.interrupt?.(true)
    this.chunks.reset()
    this.white.clear(); this.black.clear(); this.at.clear(); this.moving.clear(); this.growing.clear(); this.held = null; this.slow = 0; this.falling = null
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
    this.interrupt?.(false)
    this.hold(null)
    this.settle()                                   // one capture at a time: an earlier one gives way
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
      land = () => { promoted.standIn = null; promoted.mesh.scale.setScalar(.01); this.show(promoted); this.growing.set(promoted, { t: 0, pawn: mover }); this.tell('promote', promoted) }
    }
    this.fly(mover, move.to, mover.kind === 'n' ? 1.45 : .14, taken, land, move.captured?.on !== move.to)
    if (move.castle) {
      const rook = at.get(move.castle.from)!
      at.delete(move.castle.from)
      at.set(move.castle.to, rook)
      this.fly(rook, move.castle.to, 2.05, null, null, false, .16)      // the rook follows, hopping over its king
    }
  }

  /* Finishes whatever is under way at once. A click during a capture does this. */
  skip() {
    for (const [p, f] of [...this.moving]) this.finish(p, f, true)
    for (const p of [...this.growing.keys()]) this.grown(p)
    this.slow = 0
    this.restless = true
  }

  /* Lifts the chosen piece a finger's width off the stone. */
  hold(square: Square | null) {
    this.held = square ? this.at.get(square) ?? null : null
    this.restless = true
  }

  /* The beaten king tips over, towards the most open side. */
  topple(white: boolean) {
    if (this.falling) return
    const found = [...this.at].find(([, p]) => p.kind === 'k' && p.white === white)
    if (!found) return
    const [square, king] = found, x = placeX(square), z = placeZ(square)
    const free = (dx: number, dz: number, n: number) => {
      const [a, b] = [x + dx * n, z + dz * n]
      return Math.abs(a) < 4 && Math.abs(b) < 4 && ![...this.at.keys()].some((s) => Math.abs(placeX(s) - a) < .5 && Math.abs(placeZ(s) - b) < .5)
    }
    const ways = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: dx, z: dz, room: !free(dx, dz, 1) ? 0 : free(dx, dz, 2) ? 2 : 1 }))
    const way = ways.sort((a, b) => b.room - a.room || (x * a.x + z * a.z) - (x * b.x + z * b.z))[0]
    this.falling = { king, t: 0, x: way.x, z: way.z, far: [.20, 1.0, 1.62][way.room] }      // with no room it leans on its neighbour
  }

  /* For the opening (Clash.ts): two pieces crack at the same time, then break. x: the side the blow comes from. */
  crackAt(p: Piece, x: number) {
    this.chunks.aim(NAMES[p.kind], p.white, new THREE.Vector3(x, .8, 0))
    wear(p.mesh, (p.white ? this.glass : this.obsidian).cracked)
  }
  crackBoth(k: number) { this.chunks.run(true, k); this.chunks.run(false, k) }
  shatter(p: Piece, push: Push, force: number) {
    this.chunks.burst(NAMES[p.kind], p.white, p.mesh, (p.white ? this.glass : this.obsidian).cracked, push, force)
    wear(p.mesh, (p.white ? this.glass : this.obsidian).plain)
  }
  linger(seconds: number) { this.slow = seconds }
  /* Puts every piece that is not on its way somewhere back on its square. */
  tidy() {
    for (const [square, p] of this.at) {
      wear(p.mesh, (p.white ? this.glass : this.obsidian).plain)
      p.mesh.visible = true
      if (this.moving.has(p) || p.standIn) continue
      p.mesh.scale.setScalar(1)
      p.mesh.position.set(placeX(square), REST + p.lift, placeZ(square))
      p.mesh.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw)
    }
    this.restless = true
  }

  /* Returns true while anything that casts a shadow may have moved. */
  update(real: number): boolean {
    if (this.warm >= 0) this.rehearse()
    // slow motion eases out again
    this.pace = this.slow > 0 ? SLOW + (1 - SLOW) * Math.max(0, 1 - this.slow / (BEAT * .4)) : 1
    this.slow = Math.max(0, this.slow - real)
    const dt = real * this.pace
    this.chunks.update(dt)
    if (this.falling && this.falling.t < 1) this.fall(this.falling, dt)
    if (!this.busy && !this.restless) return false
    this.restless = false
    for (const p of this.at.values()) {
      if (p === this.falling?.king) continue
      const want = p === this.held ? HELD : 0, gap = want - p.lift
      if (!gap || this.moving.has(p)) continue
      p.lift = Math.abs(gap) < .001 ? want : p.lift + gap * Math.min(1, dt * 14)
      p.mesh.position.y = REST + p.lift
      if (p.lift !== want) this.restless = true
    }
    for (const [p, f] of [...this.moving]) if (this.moving.get(p) === f) this.advance(p, f, dt)
    for (const [p, g] of [...this.growing]) {
      g.t += dt / GROW
      if (g.t >= 1) { this.grown(p); continue }
      // the pawn sinks into the light as the new piece rises out of it
      const up = 1 - (1 - g.t) ** 3, rise = up + Math.sin(g.t * Math.PI) * .10, down = Math.max(.01, 1 - g.t * 2.2)
      p.mesh.scale.set(.55 + .45 * up, Math.max(.01, rise), .55 + .45 * up)
      g.pawn.mesh.scale.set(.4 + .6 * down, down, .4 + .6 * down)
    }
    return true
  }

  private fall(f: NonNullable<PieceSet['falling']>, dt: number) {
    const { king } = f, { mesh } = king
    f.t = calm() ? 1 : Math.min(1, f.t + dt / 1.15)
    // slow to start, quick to land, and one small bounce
    const down = Math.min(1, f.t / .78), bounce = f.t > .78 ? Math.sin((f.t - .78) / .22 * Math.PI) * .07 : 0
    const a = f.far * (down ** 2.6 - bounce), r = RADIUS.k * .96, back = r * (1 - Math.cos(a))
    if (f.t >= .78 && (f.t - dt / 1.15 < .78 || calm())) this.tell('fall', king)
    const spot = [...this.at].find(([, p]) => p === king)![0]
    mesh.position.set(placeX(spot) + f.x * back, REST + r * Math.sin(a), placeZ(spot) + f.z * back)
    mesh.quaternion.setFromAxisAngle(this.axis.set(f.z, 0, -f.x), a)
    this.restless = true
  }

  private advance(p: Piece, f: Flight, dt: number) {
    const { plan, victim, run } = f, { mesh } = p, was = f.t
    f.t += dt
    if (plan.back ? was < plan.back && f.t >= plan.back : was <= 0 && f.t > 0) this.tell('go', p)
    const lunge = f.t - plan.back, hold = lunge - plan.go, settle = hold - plan.hold
    let k: number, raised = 0
    if (lunge < 0) {                                        // draw back
      const u = Math.sin(Math.max(0, f.t / plan.back) * Math.PI / 2)
      k = -DRAWN_BACK / run * u; raised = RAISED * u
    } else if (hold < 0) {
      const u = lunge / plan.go, from = plan.back ? -DRAWN_BACK / run : 0
      k = from + (plan.stop - from) * (victim ? u ** 2.3 : inOut(u)); raised = plan.back ? RAISED : 0
    } else if (settle < 0) {                                // hold still while the cracks run
      k = plan.stop; raised = RAISED
      if (victim) this.crack(p, f, victim, hold / plan.hold)
    } else {
      if (f.victim) this.strike(p, f)
      const u = plan.settle ? Math.min(1, settle / plan.settle) : 1, e = 1 - (1 - u) ** 3
      k = plan.stop + (1 - plan.stop) * e; raised = plan.back ? RAISED * (1 - e) : 0
      if (u === 1) { this.finish(p, f, true); return }
    }
    const over = Math.max(0, k)
    mesh.position.set(f.x0 + (f.x - f.x0) * k, REST + f.y0 * (1 - over) + f.leap * 4 * over * (1 - over) + raised, f.z0 + (f.z - f.z0) * k)
    // it leans into the move, then rocks back as it slows
    this.axis.set((f.z - f.z0) / run, 0, -(f.x - f.x0) / run)
    const share = Math.max(0, Math.min(1, lunge / plan.go))
    const lean = plan.back ? (lunge < 0 ? -.10 * raised / RAISED : hold < 0 ? -.10 + .26 * share : .16 * raised / RAISED) : Math.sin(share * Math.PI * 2) * LEAN * Math.min(1, run / 3)
    mesh.quaternion.setFromAxisAngle(this.axis, lean)
    mesh.quaternion.multiply(this.tilt.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw))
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
    const mesh = new THREE.Mesh(this.shapes[NAMES[kind]], undefined)
    mesh.userData.full = mesh.geometry; mesh.userData.light = this.shapes[`${NAMES[kind]}_light`]
    wear(mesh, (white ? this.glass : this.obsidian).plain)
    mesh.name = `${white ? 'white' : 'black'} ${NAMES[kind]}`
    mesh.castShadow = !white
    // knights face the other side, almost side-on, so that the horse reads from both seats
    const yaw = kind === 'n' ? (white ? .1 : -2.9) : kind === 'b' ? -.7 : 0
    mesh.rotation.y = yaw
    mesh.position.set(placeX(square), REST, placeZ(square))
    const piece: Piece = { kind, white, mesh, yaw, lift: 0, standIn: null }
    mesh.userData.piece = piece
    return piece
  }
  private show(p: Piece) { (p.white ? this.white : this.black).add(p.mesh); this.restless = true }
  private hide(p: Piece) { p.mesh.removeFromParent(); this.restless = true }

  private fly(p: Piece, to: Square, leap: number, victim: Piece | null, land: Flight['land'], beside = false, wait = 0) {
    // moved again before landing: finish what the first flight was going to do
    const before = this.moving.get(p)
    if (before) this.finish(p, before, false)
    if (p.standIn) this.arrive(p.standIn)
    if (this.growing.has(p)) this.grown(p)
    const from = p.mesh.position, x = placeX(to), z = placeZ(to), run = Math.hypot(x - from.x, z - from.z) || .001
    const time = .40 + run * .07 + (leap > 1 ? .2 : 0), major = victim?.kind === 'q' || victim?.kind === 'r'
    const plan: Plan = calm() ? { back: 0, go: .01, hold: 0, settle: 0, stop: 1 }
      : !victim ? { back: 0, go: time, hold: 0, settle: 0, stop: 1 }
      // a pawn taking in passing stops level with its victim instead of in front of it
      : { back: .15, go: .20 + run * (leap > 1 ? .11 : .032), hold: major ? .48 : .34, settle: .26, stop: beside ? .5 : 1 - Math.min(REACH, run * .7) / run }
    this.moving.set(p, { t: -wait, plan, x0: from.x, z0: from.z, y0: from.y - REST, x, z, run, leap, victim, aimed: false, land })
    if (victim) { this.arriveAll(victim); this.tell('lift', p) }
  }
  private push(p: Piece, victim: Piece): Push {
    const x = victim.mesh.position.x - p.mesh.position.x, z = victim.mesh.position.z - p.mesh.position.z, l = Math.hypot(x, z) || 1
    return { x: x / l, z: z / l }
  }
  private crack(p: Piece, f: Flight, victim: Piece, k: number) {
    if (!f.aimed) {
      f.aimed = true
      const push = this.push(p, victim), r = RADIUS[victim.kind] * .7
      const blow = new THREE.Vector3(-push.x * r, HEIGHT[victim.kind] * (f.leap > 1 ? .8 : .45), -push.z * r)
      this.chunks.aim(NAMES[victim.kind], victim.white, blow.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -victim.yaw))
      wear(victim.mesh, (victim.white ? this.glass : this.obsidian).cracked)
      this.tell('crack', victim, push)
    }
    this.chunks.run(victim.white, k)
  }
  /* The victim breaks. */
  private strike(p: Piece, f: Flight) {
    const victim = f.victim!, push = this.push(p, victim)
    f.victim = null
    this.hide(victim)
    if (calm()) { this.tell('break', victim, push); return }
    const major = victim.kind === 'q' || victim.kind === 'r'
    if (!f.aimed) this.crack(p, f, victim, 1)
    this.chunks.burst(NAMES[victim.kind], victim.white, victim.mesh, (victim.white ? this.glass : this.obsidian).cracked, push, major ? 1.15 : 1)
    if (major) this.slow = BEAT
    this.tell('break', victim, push)
  }
  private finish(p: Piece, f: Flight, there: boolean) {
    this.moving.delete(p)
    if (f.victim) this.strike(p, f)
    if (there) {
      p.lift = 0
      p.mesh.position.set(f.x, REST, f.z)
      p.mesh.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw)
      this.tell('land', p)
    }
    f.land?.()
    this.restless = true
  }
  private grown(p: Piece) {
    this.hide(this.growing.get(p)!.pawn)
    this.growing.delete(p)
    p.mesh.scale.setScalar(1)
  }
  private arrive(p: Piece) {
    const f = this.moving.get(p)
    if (f) this.finish(p, f, true)
  }
  /* A piece about to be taken stands where the rules say it stands, whatever it was still doing. */
  private arriveAll(p: Piece) {
    if (p.standIn) this.arrive(p.standIn)
    this.arrive(p)
    if (this.growing.has(p)) this.grown(p)
  }
  private settle() {
    for (const [p, f] of [...this.moving]) if (f.victim) this.finish(p, f, true)
    this.slow = 0
  }
  private rehearse() {
    const on = this.warm-- > 0
    for (const [group, look] of [[this.white, this.glass], [this.black, this.obsidian]] as const) {
      const mesh = group.children[0] as THREE.Mesh | undefined
      if (mesh) wear(mesh, on ? look.cracked : look.plain)
    }
  }
  private still: Push = { x: 0, z: 0 }
  private tell(what: Moment, p: Piece, push = this.still) { this.onMoment(what, p, push) }
}
