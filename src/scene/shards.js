import * as THREE from 'three'

const POOL = 180, BURST = 56, LIFE = 1.7

/* A captured piece breaks into splinters that bounce on the stone or fall into the cloud. */
export function buildShards(obsidian) {
  const splinter = new THREE.TetrahedronGeometry(1)
  // clear splinters without true refraction: they are small, quick and cheap to draw
  const crystal = new THREE.MeshPhysicalMaterial({
    color: '#efe9dc', roughness: 0.04, transparent: true, opacity: 0.62, envMapIntensity: 2, clearcoat: 1, flatShading: true,
  })
  const black = obsidian.clone()
  black.flatShading = true
  const group = new THREE.Group()
  group.name = 'shards'
  const pools = [crystal, black].map((material) => {
    const mesh = new THREE.InstancedMesh(splinter, material, POOL)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    group.add(mesh)
    return { mesh, next: 0, list: Array.from({ length: POOL }, () => ({ age: LIFE, at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: new THREE.Vector3() })) }
  })
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  const none = new THREE.Matrix4().makeScale(0, 0, 0)
  for (const { mesh } of pools) for (let i = 0; i < POOL; i++) mesh.setMatrixAt(i, none)
  const spread = (n) => (Math.random() - 0.5) * 2 * n

  return {
    group,
    burst(shape, white, place, push) {
      const pool = pools[white ? 0 : 1], points = shape.attributes.position
      for (let n = 0; n < BURST; n++) {
        const p = pool.list[pool.next]
        pool.next = (pool.next + 1) % POOL
        const depth = 0.35 + Math.random() * 0.65
        p.at.fromBufferAttribute(points, (Math.random() * points.count) | 0)
        p.v.set(p.at.x * 3.4 + push.x * 1.5 + spread(0.5), 0.9 + Math.random() * 1.9, p.at.z * 3.4 + push.z * 1.5 + spread(0.5))
        p.at.set(p.at.x * depth + place.x, p.at.y, p.at.z * depth + place.z)
        p.axis.set(spread(1), spread(1), spread(1)).normalize()
        p.turn.setFromAxisAngle(p.axis, spread(3))
        p.spin = 3 + Math.random() * 9
        const big = 0.03 + Math.random() ** 2 * 0.085
        p.size.set(big, big * (0.5 + Math.random()), big * (0.35 + Math.random() * 0.4))
        p.age = Math.random() * 0.25
      }
    },
    update(dt) {
      for (const { mesh, list } of pools) {
        let changed = false
        list.forEach((p, i) => {
          if (p.age >= LIFE) return
          changed = true
          p.age += dt
          p.v.y -= 7.5 * dt
          p.at.addScaledVector(p.v, dt)
          if (p.at.y < 0.03 && p.v.y < 0 && p.at.y > -0.3 && Math.abs(p.at.x) < 4 && Math.abs(p.at.z) < 4) {
            p.at.y = 0.03
            p.v.set(p.v.x * 0.6, -p.v.y * 0.32, p.v.z * 0.6)
            p.spin *= 0.55
          }
          p.turn.premultiply(q.setFromAxisAngle(p.axis, p.spin * dt))
          const left = Math.min(1, Math.max(0, (LIFE - p.age) / 0.6))
          mesh.setMatrixAt(i, p.age >= LIFE ? none : m.compose(p.at, p.turn, s.copy(p.size).multiplyScalar(left)))
        })
        if (changed) mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
