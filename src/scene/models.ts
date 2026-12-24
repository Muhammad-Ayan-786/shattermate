import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'

/* Shapes are stored as 16-bit whole numbers. This turns them back into board units. */
export function shapesOf(gltf: GLTF): Record<string, THREE.BufferGeometry> {
  const out: Record<string, THREE.BufferGeometry> = {}
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const g = new THREE.BufferGeometry()
    for (const name of ['position', 'normal']) {
      const from = o.geometry.getAttribute(name), to = new Float32Array(from.count * 3)
      for (let i = 0; i < from.count; i++) to.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3)
      g.setAttribute(name, new THREE.BufferAttribute(to, 3))
    }
    g.setIndex(o.geometry.index)
    g.applyMatrix4(o.matrixWorld)
    g.computeBoundingSphere()
    out[o.name] = g
  })
  return out
}
