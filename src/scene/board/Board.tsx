import { useLayoutEffect, useMemo, useState } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { shapesOf } from '../models'
import type { Mirror } from './mirror'
import { Coordinates } from './Coordinates'
import { frameMaterial, goldMaterial, stoneMaterial } from './stone'

const BASE = import.meta.env.BASE_URL

export function Board({ mirror, ember }: { mirror: Mirror; ember: number }) {
  const model = useLoader(GLTFLoader, `${BASE}models/board.glb`)
  const [marble, black] = useLoader(THREE.TextureLoader, [`${BASE}textures/marble.webp`, `${BASE}textures/blackstone.webp`])
  const [glow] = useState({ value: ember })
  useLayoutEffect(() => { glow.value = ember }, [glow, ember])
  const parts = useMemo(() => {
    for (const t of [marble, black]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true }
    return {
      shapes: shapesOf(model),
      top: new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
      stone: stoneMaterial(marble, black, mirror), frame: frameMaterial(black, glow), gold: goldMaterial(),
    }
  }, [model, marble, black, mirror, glow])
  return (
    <group name="board">
      <mesh geometry={parts.top} material={parts.stone} receiveShadow />
      <mesh geometry={parts.shapes.frame} material={parts.frame} receiveShadow />
      <mesh geometry={parts.shapes.gold} material={parts.gold} />
      <Coordinates />
    </group>
  )
}
