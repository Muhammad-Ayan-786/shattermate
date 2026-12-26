import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const BASE = import.meta.env.BASE_URL, unpack = (loader: GLTFLoader) => { loader.setMeshoptDecoder(MeshoptDecoder) }
const model = (name: string) => `${BASE}models/${name}.glb`, STONES = ['marble', 'blackstone'].map((name) => `${BASE}textures/${name}.webp`)

export const useModel = (name: 'board' | 'pieces' | 'shards') => useLoader(GLTFLoader, model(name), unpack)
export const useStones = () => useLoader(THREE.TextureLoader, STONES)

/* Everything starts downloading at once, instead of each part waiting for the one before it. */
export function loadEarly() {
  for (const name of ['board', 'pieces', 'shards']) useLoader.preload(GLTFLoader, model(name), unpack)
  useLoader.preload(THREE.TextureLoader, STONES)
}

/* Shapes are stored as 16-bit whole numbers. This turns them back into board units. */
export function shapesOf(gltf: GLTF): Record<string, THREE.BufferGeometry> {
  const out: Record<string, THREE.BufferGeometry> = {}
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const full = o.name.endsWith('_light') && out[o.name.slice(0, -6)]
    if (full) {              // a light twin: the same corners, a shorter list of triangles
      const g = out[o.name] = new THREE.BufferGeometry()
      for (const name of ['position', 'normal']) g.setAttribute(name, full.getAttribute(name))
      g.setIndex(o.geometry.index); g.boundingSphere = full.boundingSphere
      return
    }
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
