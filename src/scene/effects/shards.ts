import * as THREE from 'three'

const POOL = 180, BURST = 56, LIFE = 1.7
type Splinter = { age: number; at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number; size: THREE.Vector3 }
const spread = (n: number) => (Math.random() - .5) * 2 * n

/* A taken piece breaks into splinters that bounce on the stone or fall into the cloud. Phase 3 builds the full capture on this. */
export class Shards {
  readonly group = new THREE.Group()
  private pools: { mesh: THREE.InstancedMesh; next: number; list: Splinter[] }[]
  private warm = 4        // drawn at no size for the first frames, so the first capture does not stutter
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private s = new THREE.Vector3()
  private none = new THREE.Matrix4().makeScale(0, 0, 0)

  constructor() {
    this.group.name = 'shards'
    const shape = new THREE.TetrahedronGeometry(1)
    // clear splinters without true refraction: they are small, quick and cheap to draw
    const glass = new THREE.MeshStandardMaterial({ color: '#efe9dc', roughness: .04, transparent: true, opacity: .62, envMapIntensity: 2, flatShading: true })
    const black = new THREE.MeshStandardMaterial({ color: '#070708', roughness: .08, envMapIntensity: 1.6, flatShading: true })
    this.pools = [glass, black].map((material) => {
      const mesh = new THREE.InstancedMesh(shape, material, POOL)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      this.group.add(mesh)
      const list = Array.from({ length: POOL }, () => ({ age: LIFE, at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: new THREE.Vector3() }))
      for (let i = 0; i < POOL; i++) mesh.setMatrixAt(i, this.none)
      return { mesh, next: 0, list }
    })
  }

  burst(shape: THREE.BufferGeometry, white: boolean, place: THREE.Vector3, push: { x: number; z: number }) {
    const pool = this.pools[white ? 0 : 1], points = shape.getAttribute('position')
    for (let n = 0; n < BURST; n++) {
      const p = pool.list[pool.next]
      pool.next = (pool.next + 1) % POOL
      const depth = .35 + Math.random() * .65
      p.at.fromBufferAttribute(points, (Math.random() * points.count) | 0)
      p.v.set(p.at.x * 3.4 + push.x * 1.5 + spread(.5), .9 + Math.random() * 1.9, p.at.z * 3.4 + push.z * 1.5 + spread(.5))
      p.at.set(p.at.x * depth + place.x, p.at.y, p.at.z * depth + place.z)
      p.axis.set(spread(1), spread(1), spread(1)).normalize()
      p.turn.setFromAxisAngle(p.axis, spread(3))
      p.spin = 3 + Math.random() * 9
      const big = .03 + Math.random() ** 2 * .085
      p.size.set(big, big * (.5 + Math.random()), big * (.35 + Math.random() * .4))
      p.age = Math.random() * .25
    }
    pool.mesh.visible = true
  }

  update(dt: number) {
    if (this.warm > 0) this.warm--
    for (const { mesh, list } of this.pools) {
      if (!mesh.visible) continue
      let live = false
      for (let i = 0; i < POOL; i++) {
        const p = list[i]
        if (p.age >= LIFE) continue
        live = true
        p.age += dt
        p.v.y -= 7.5 * dt
        p.at.addScaledVector(p.v, dt)
        if (p.at.y < .03 && p.v.y < 0 && p.at.y > -.3 && Math.abs(p.at.x) < 4.75 && Math.abs(p.at.z) < 4.75) {
          p.at.y = .03
          p.v.set(p.v.x * .6, -p.v.y * .32, p.v.z * .6)
          p.spin *= .55
        }
        p.turn.premultiply(this.q.setFromAxisAngle(p.axis, p.spin * dt))
        const left = Math.min(1, Math.max(0, (LIFE - p.age) / .6))
        mesh.setMatrixAt(i, p.age >= LIFE ? this.none : this.m.compose(p.at, p.turn, this.s.copy(p.size).multiplyScalar(left)))
      }
      mesh.instanceMatrix.needsUpdate = true
      if (!live && !this.warm) mesh.visible = false
    }
  }
}
