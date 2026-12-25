import * as THREE from 'three'
import type { Square } from '@/core/types'
import { sound } from '@/audio/sound'
import { openMenu } from '@/stores/opening'
import { useView } from '@/stores/view'
import { calm } from '../calm'
import type { Blast } from '../effects/Blast'
import type { Shards } from '../effects/shards'
import { shake } from '../shake'
import { placeX, placeZ } from '../squares'
import type { Piece, PieceSet } from './PieceSet'

/* Seconds: the kings come in, draw back, strike, and hold while the cracks run. */
const COME = 1.45, DRAW = .30, STRIKE = .17, HOLD = .50
const STAND = 1.12, BACK = .17, TOUCH = .41         // how far from the middle each king is
const LINGER = .42                                             // after the blast, before the camera rises
const FLY = .72, STILL = 1.9                                   // a piece's flight to its square; how long the calm version shows the kings
type Thrown = { piece: Piece; x: number; z: number; wait: number; high: number; spin: number; down: boolean }

/* The opening. It borrows the pieces that stand on the board: the two kings meet in the middle, break,
   and every piece flies out of the blast to its own square. */
export class Clash {
  active = false
  private kings: [Piece, Piece] | null = null
  private thrown: Thrown[] = []
  private far = 4.7         // where the kings start: just outside the picture
  private t = 0
  private struck = 0        // 0 not yet, 1 cracking, 2 broken
  private since = 0         // real seconds since the blast
  private middle = new THREE.Vector3()
  private axis = new THREE.Vector3(0, 0, 1)
  private turn = new THREE.Quaternion()

  constructor(private set: PieceSet, private shards: Shards, private blast: Blast) {}

  /* Returns true while it moves the pieces. dt: real seconds. */
  update(dt: number, slow: number, camera: THREE.PerspectiveCamera): boolean {
    const { opening } = useView.getState(), wanted = opening === 'clash' || opening === 'blast' || opening === 'after'
    if (!wanted) { if (this.active) this.end(); return false }
    if (!this.active) { if (opening !== 'clash') { openMenu(null); return false } this.begin(camera) }
    if (this.struck < 2) this.meet(dt)
    else { this.since += dt; this.spread(dt * slow) }
    return true
  }

  private begin(camera: THREE.PerspectiveCamera) {
    this.far = Math.min(7, Math.tan(camera.fov * Math.PI / 360) * camera.position.length() * camera.aspect + .45)
    this.active = true; this.t = 0; this.struck = 0; this.since = 0
    this.set.interrupt = (fresh) => { if (fresh && this.struck < 2) this.kings = null; else this.end() }       // another position is being set up: take its kings instead
    this.take()
    if (!calm()) { sound('rush', { pan: -.6, low: .62 }); sound('rush', { pan: .6, low: .55 }) }
  }

  private take() {
    const all = [...this.set.at.values()], find = (white: boolean) => all.find((p) => p.kind === 'k' && p.white === white)!
    this.kings = [find(true), find(false)]
    for (const p of all) p.mesh.visible = false
    this.thrown = [...this.set.at].map(([square, piece]) => {
      const x = placeX(square as Square), z = placeZ(square as Square), far = Math.hypot(x, z)
      return { piece, x, z, wait: far * .06 + Math.random() * .08, high: .55 + far * .09 + Math.random() * .35, spin: (Math.random() < .5 ? -1 : 1) * (2 + Math.random() * 3), down: false }
    })
  }

  private meet(dt: number) {
    if (!this.kings) this.take()
    const was = this.t, t = this.t += dt, [white, black] = this.kings!, passed = (at: number) => was < at && t >= at
    let from: number, lean = 0
    if (calm()) {
      from = STAND * .8
      if (t >= STILL) { this.struck = 2; useView.setState({ opening: 'blast' }); return }        // the picture goes dark, see Opening.tsx
    } else if (t < COME) {
      const u = 1 - (1 - t / COME) ** 3
      from = this.far + (STAND - this.far) * u; lean = -.10 * Math.sin(Math.min(1, t / COME) * Math.PI)
    } else if (t < COME + DRAW) {
      const u = Math.sin((t - COME) / DRAW * Math.PI / 2)
      from = STAND + BACK * u; lean = -.09 * u
    } else if (t < COME + DRAW + STRIKE) {
      const u = ((t - COME - DRAW) / STRIKE) ** 2
      from = STAND + BACK + (TOUCH - STAND - BACK) * u; lean = -.09 + .21 * u
    } else {
      const k = Math.min(1, (t - COME - DRAW - STRIKE) / HOLD)
      from = TOUCH + Math.sin(t * 95) * .006 * k; lean = .12
      if (!this.struck) this.crack()
      this.set.crackBoth(k); this.blast.gather(k)
      this.shards.light(this.middle, '#ff7a2a', 2 + 3.5 * k, .3 + .9 * k)
      if (k === 1) { this.break(); return }
    }
    if (passed(COME + DRAW * .6)) { sound('rush', { pan: -.4 }); sound('rush', { pan: .4, low: .85 }) }
    this.stand(white, -from, lean); this.stand(black, from, -lean)
  }

  private stand({ mesh }: Piece, x: number, lean: number) {
    mesh.visible = true
    mesh.position.set(x, .0006, 0)
    mesh.quaternion.setFromAxisAngle(this.axis, -lean)
  }

  private crack() {
    this.struck = 1
    const [white, black] = this.kings!
    this.set.crackAt(white, .29); this.set.crackAt(black, -.29)
    shake.now = .5
    sound('crack', { low: .9 }); sound('land', { low: .55 })
  }

  private break() {
    this.struck = 2
    for (const [n, king] of this.kings!.entries()) {
      const push = { x: n ? .42 : -.42, z: .12 }
      king.mesh.visible = false
      this.set.shatter(king, push, 1.5)
      for (let i = 0; i < 2; i++) this.shards.burst(king.mesh.geometry, king.white, king.mesh.position, push)
    }
    this.set.linger(.5)
    this.shards.light(this.middle, '#ff8a3a', 9.5, 1.7)
    this.blast.burst()
    shake.now = 1.8
    sound('glass', { pan: -.35 }); sound('stone', { pan: .35, low: .85 }); sound('boom', { low: .8 })
    useView.setState({ opening: 'blast' })
  }

  /* The pieces fly out to their squares. */
  private spread(dt: number) {
    if (calm()) { if (this.since > .45) { this.end(); openMenu(null) } return }
    if (useView.getState().opening === 'blast' && this.since >= LINGER) openMenu('after')
    this.t += dt
    const t = this.t - COME - DRAW - STRIKE - HOLD
    let flying = false, landed = 0
    this.thrown.forEach((o, i) => {
      const u = Math.min(1, (t - o.wait) / FLY), { mesh, yaw } = o.piece
      if (u <= 0) { flying = true; return }
      if (o.down) return
      const go = 1 - (1 - u) ** 1.7, size = Math.min(1, .15 + u * 1.7)
      mesh.visible = true
      mesh.position.set(o.x * go, .0006 + .55 * (1 - go) + o.high * 4 * u * (1 - u), o.z * go)
      mesh.scale.setScalar(size)
      // it tumbles as it leaves and is upright well before it lands
      const left = (1 - u) ** 1.6
      mesh.quaternion.setFromAxisAngle(this.axis, o.spin * .55 * left)
      mesh.quaternion.multiply(this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw + o.spin * left))
      if (u < 1) { flying = true; return }
      o.down = true
      if (i % 6 === 0 && !landed++) sound('land', { pan: o.x * .11, low: .85 + (i % 5) * .06 })
    })
    if (!flying) { this.end(); useView.setState({ opening: null }) }
  }

  /* Everything stands where the rules say it stands, at once. */
  private end() {
    this.active = false; this.set.interrupt = null; this.kings = null; this.thrown = []
    this.set.tidy(); this.blast.end()
  }
}
