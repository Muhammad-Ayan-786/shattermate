import * as THREE from 'three'
import { glow } from './shards'

const HEART = .95        // the height at which the kings strike

/* The light of the opening's clash: a heart that grows between the kings, and a ring that runs out over the stone.
   Both use the same drawing program as the flash under a breaking piece. */
export class Blast {
  readonly group = new THREE.Group()
  private heart: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private ring: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  private warm = 4        // drawn at almost no size for the first frames, so that nothing has to be sent later
  private age = -1

  constructor() {
    const look = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })
    this.group.name = 'blast'
    this.heart = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), look(glow()))
    this.heart.position.y = HEART
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), look(hoop()))
    this.ring.position.y = .012
    for (const m of [this.heart, this.ring]) { m.scale.setScalar(.001); m.renderOrder = 6; this.group.add(m) }
  }

  /* k from 0 to 1 while the cracks run. */
  gather(k: number) {
    this.heart.visible = true
    this.heart.scale.setScalar(.5 + k * k * 2.1)
    this.heart.material.color.set('#ff8a3c').multiplyScalar(.5 + 2.2 * k * k)
    this.heart.material.opacity = Math.min(1, k * 2)
  }
  burst() { this.age = 0; this.heart.visible = this.ring.visible = true }
  end() { this.age = -1; if (this.warm <= 0) this.heart.visible = this.ring.visible = false }

  update(dt: number, camera: THREE.Camera) {
    if (this.warm > 0 && !--this.warm && this.age < 0) this.end()
    if (this.heart.visible) this.heart.quaternion.copy(camera.quaternion)
    if (this.age < 0) return
    this.age += dt
    const t = this.age, heart = this.heart.material, ring = this.ring.material
    this.heart.scale.setScalar(2.6 + 11 * (1 - Math.exp(-t * 7)))
    heart.color.set('#ffb070').multiplyScalar(3.4); heart.opacity = Math.exp(-t * 3.4)
    this.ring.scale.setScalar(1 + 12.5 * (1 - Math.exp(-t * 3.4)))
    ring.color.set('#ffa55c').multiplyScalar(2.4); ring.opacity = Math.exp(-t * 3.2)
    if (t > 1.6) this.end()
  }
}

/* A thin circle of light with a soft wake inside it. */
function hoop() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!, r = g.createRadialGradient(256, 256, 0, 256, 256, 256)
  r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.55, 'rgba(255,255,255,.03)'); r.addColorStop(.86, 'rgba(255,255,255,.26)'); r.addColorStop(.93, 'rgba(255,255,255,1)'); r.addColorStop(.97, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 512, 512)
  return new THREE.CanvasTexture(c)
}
