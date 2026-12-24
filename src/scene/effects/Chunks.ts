import * as THREE from 'three'
import { wear } from '../passes'
import { CHUNKS, type Crack } from '../pieces/glass'

const LIFE = 2.3, COOL = .85, HALF = 4.75
export type Push = { x: number; z: number }
type Chunk = { mesh: THREE.Mesh; centre: THREE.Vector3; at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number }
type Set = { crack: Crack; group: THREE.Group; chunks: Chunk[]; age: number }
const spread = (n: number) => (Math.random() - .5) * 2 * n

/* The real broken parts of a taken piece. There is one set for each colour, used again for every capture. */
export class Chunks {
  private sets: [white: Set, black: Set]
  private q = new THREE.Quaternion()
  private m = new THREE.Matrix4()
  private v = new THREE.Vector3()
  private one = new THREE.Vector3()

  constructor(private shapes: Record<string, THREE.BufferGeometry>, private seeds: Record<string, number[]>, groups: [THREE.Group, THREE.Group], cracks: [Crack, Crack]) {
    this.sets = groups.map((group, n) => ({
      crack: cracks[n], group, age: LIFE,
      chunks: Array.from({ length: CHUNKS }, () => {
        const mesh = new THREE.Mesh()
        mesh.matrixAutoUpdate = false
        mesh.frustumCulled = false
        return { mesh, centre: new THREE.Vector3(), at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0 }
      }),
    })) as unknown as [Set, Set]
  }

  /* Gets a piece ready to crack. 'from' is where the blow lands, in the piece's own space. */
  aim(kind: string, white: boolean, from: THREE.Vector3) {
    const set = this.sets[white ? 0 : 1]
    this.clear(set)
    set.crack.crackSeeds.value.forEach((s, i) => s.fromArray(this.seeds[kind], i * 3))
    set.crack.crackFrom.value.copy(from)
    this.run(white, 0)
  }
  /* k from 0 to 1: the cracks race across, and brighten just before the end. */
  run(white: boolean, k: number) {
    const { crack } = this.sets[white ? 0 : 1]
    crack.crackFront.value = k * 2.1
    crack.crackHeat.value = .55 + .45 * k + 1.1 * Math.max(0, k - .8) * 5
  }

  burst(kind: string, white: boolean, piece: THREE.Mesh, material: THREE.Material, push: Push, force: number) {
    const set = this.sets[white ? 0 : 1], { crack } = set
    crack.crackFront.value = 9
    crack.crackHeat.value = 1.7
    set.age = 0
    set.chunks.forEach((c, i) => {
      c.mesh.geometry = this.shapes[`${kind}_${i}`]
      wear(c.mesh, material)
      c.centre.copy(crack.crackSeeds.value[i])
      c.turn.copy(piece.quaternion)
      c.at.copy(c.centre).applyQuaternion(piece.quaternion).add(piece.position)
      const dx = c.at.x - piece.position.x, dz = c.at.z - piece.position.z, out = Math.hypot(dx, dz) + .05
      // the whole blow carries on past the piece, and every chunk also flies away from the middle
      const speed = (1.5 + Math.random() * 1.6) * force
      c.v.set(dx / out * speed + push.x * 3.1 * force + spread(.5), 1.2 + c.at.y * 1.9 + Math.random() * 1.3, dz / out * speed + push.z * 3.1 * force + spread(.5))
      c.axis.set(spread(1), spread(1), spread(1)).normalize()
      c.spin = 2 + Math.random() * 7
      set.group.add(c.mesh)
      this.place(c, 1)
    })
  }

  update(dt: number) {
    for (const set of this.sets) {
      if (set.age >= LIFE) continue
      set.age += dt
      if (set.age >= LIFE) { this.clear(set); continue }
      set.crack.crackHeat.value = 1.7 * Math.max(0, 1 - set.age / COOL) ** 2
      const left = Math.min(1, (LIFE - set.age) / .5)
      for (const c of set.chunks) {
        c.v.y -= 8.5 * dt
        c.at.addScaledVector(c.v, dt)
        if (c.at.y < .07 && c.v.y < 0 && c.at.y > -.35 && Math.abs(c.at.x) < HALF && Math.abs(c.at.z) < HALF) {
          c.at.y = .07
          c.v.set(c.v.x * .82, -c.v.y * .34, c.v.z * .82)
          c.spin *= .7
        }
        c.turn.premultiply(this.q.setFromAxisAngle(c.axis, c.spin * dt))
        this.place(c, left)
      }
    }
  }

  private place(c: Chunk, size: number) {
    c.mesh.matrix.compose(c.at, c.turn, this.one.setScalar(size)).multiply(this.m.makeTranslation(this.v.copy(c.centre).negate()))
    c.mesh.matrixWorldNeedsUpdate = true
  }
  private clear(set: Set) {
    set.age = LIFE
    set.crack.crackHeat.value = 0
    for (const c of set.chunks) c.mesh.removeFromParent()
  }
  reset() { this.sets.forEach((s) => this.clear(s)) }
}
