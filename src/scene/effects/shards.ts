import * as THREE from 'three'

const POOL = 200, BURST = 90, LIFE = 1.7
type Splinter = { age: number; at: THREE.Vector3; v: THREE.Vector3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number; size: THREE.Vector3 }
const spread = (n: number) => (Math.random() - .5) * 2 * n

/* The fine splinters and the flash of a breaking piece. The larger parts are real chunks of it, in Chunks.ts. */
export class Shards {
  readonly group = new THREE.Group()
  private flash: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private pools: { mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; next: number; list: Splinter[] }[]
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
    const black = new THREE.MeshStandardMaterial({ color: '#070708', emissive: '#ff5a14', emissiveIntensity: 0, roughness: .08, envMapIntensity: 1.6, flatShading: true })
    this.pools = [glass, black].map((material) => {
      const mesh = new THREE.InstancedMesh(shape, material, POOL)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      this.group.add(mesh)
      const list = Array.from({ length: POOL }, () => ({ age: LIFE, at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: new THREE.Vector3() }))
      for (let i = 0; i < POOL; i++) mesh.setMatrixAt(i, this.none)
      return { mesh, next: 0, list }
    })
    // light thrown on the stone as it breaks
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    this.flash.renderOrder = 5
    this.group.add(this.flash)
  }

  light(place: THREE.Vector3, colour: string, size: number, strength = 1) {
    this.flash.position.set(place.x, .005, place.z)
    this.flash.scale.setScalar(size)
    this.flash.material.color.set(colour).multiplyScalar(strength)
    this.flash.material.opacity = 1
    this.flash.visible = true
  }

  burst(shape: THREE.BufferGeometry, white: boolean, place: THREE.Vector3, push: { x: number; z: number }) {
    const pool = this.pools[white ? 0 : 1], points = shape.getAttribute('position')
    for (let n = 0; n < BURST; n++) {
      const p = pool.list[pool.next]
      pool.next = (pool.next + 1) % POOL
      const depth = .35 + Math.random() * .65
      p.at.fromBufferAttribute(points, (Math.random() * points.count) | 0)
      const force = 1 + Math.random() * 2.4
      p.v.set((p.at.x * 5 + push.x * 1.7) * force + spread(.6), .9 + p.at.y + Math.random() * 2.2, (p.at.z * 5 + push.z * 1.7) * force + spread(.6))
      p.at.set(p.at.x * depth + place.x, p.at.y, p.at.z * depth + place.z)
      p.axis.set(spread(1), spread(1), spread(1)).normalize()
      p.turn.setFromAxisAngle(p.axis, spread(3))
      p.spin = 3 + Math.random() * 9
      const big = .012 + Math.random() ** 3 * .05
      p.size.set(big, big * (.5 + Math.random()), big * (.35 + Math.random() * .4))
      p.age = Math.random() * .25
    }
    pool.mesh.visible = true
    if (!white) pool.mesh.material.emissiveIntensity = 5
  }

  update(dt: number) {
    if (this.warm > 0) this.warm--
    const { material } = this.flash, black = this.pools[1].mesh.material
    material.opacity *= Math.exp(-dt * 5)
    if (!this.warm && material.opacity < .01) this.flash.visible = false
    black.emissiveIntensity *= Math.exp(-dt * 2.6)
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

export function glow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.42)'); r.addColorStop(.6, 'rgba(255,255,255,.09)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
