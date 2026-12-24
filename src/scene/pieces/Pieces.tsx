import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { shapesOf } from '../models'
import type { Quality } from '../quality'
import type { Passes } from '../passes'
import { SUN } from '../sky/sky'
import { glassMaterial, obsidianMaterial } from './glass'
import { RADIUS, START } from './setup'

const LIFT = 0.0006

export function Pieces({ passes, quality }: { passes: Passes; quality: Quality }) {
  const model = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}models/pieces.glb`)
  const shapes = useMemo(() => shapesOf(model), [model])
  const obsidian = useMemo(obsidianMaterial, [])
  const glass = useMemo(
    () => glassMaterial(passes.glass, { spread: quality.spread }),
    [passes, quality.spread],
  )
  useEffect(() => () => glass.dispose(), [glass])
  const white = useRef<THREE.Group>(null), black = useRef<THREE.Group>(null)
  useLayoutEffect(() => { passes.white = white.current; passes.black = black.current }, [passes])

  const set = (isWhite: boolean) => START.filter((p) => p.white === isWhite).map((p) => (
    <mesh
      key={`${p.x} ${p.z}`} name={`${isWhite ? 'white' : 'black'} ${p.kind}`}
      geometry={shapes[p.kind]} material={isWhite ? glass : obsidian}
      position={[p.x, LIFT, p.z]} castShadow={!isWhite}
      // knights face the other side, turned a little so the head reads from the seat
      rotation-y={p.kind === 'knight' ? (isWhite ? .75 : -2.2) : p.kind === 'bishop' ? -.7 : 0}
    />
  ))
  return (
    <>
      <group ref={white} name="glass">{set(true)}</group>
      <group ref={black} name="obsidian">{set(false)}</group>
      <Grounding />
    </>
  )
}

/* Soft shade under every piece, and the light each glass piece gathers and throws across the stone. */
function Grounding() {
  const shade = useRef<THREE.InstancedMesh>(null), light = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => ({
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shade: new THREE.MeshBasicMaterial({ map: spot(false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    light: new THREE.MeshBasicMaterial({ map: spot(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .34, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  }), [])
  const glass = useMemo(() => START.filter((p) => p.white), [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    START.forEach((p, i) => {
      const size = RADIUS[p.kind] * (p.white ? 2.35 : 2.75)
      o.position.set(p.x, .0015, p.z); o.rotation.set(0, 0, 0); o.scale.set(size, 1, size); o.updateMatrix()
      shade.current!.setMatrixAt(i, o.matrix)
    })
    glass.forEach((p, i) => {
      o.position.set(p.x - SUN.x * .74, .002, p.z - SUN.z * .74); o.rotation.set(0, -Math.atan2(SUN.z, SUN.x), 0); o.scale.set(1.5, 1, 1); o.updateMatrix()
      light.current!.setMatrixAt(i, o.matrix)
    })
    shade.current!.instanceMatrix.needsUpdate = light.current!.instanceMatrix.needsUpdate = true
  }, [glass])
  return (
    <group name="grounding">
      <instancedMesh ref={shade} args={[parts.plane, parts.shade, START.length]} frustumCulled={false} renderOrder={2} />
      <instancedMesh ref={light} args={[parts.plane, parts.light, glass.length]} frustumCulled={false} renderOrder={3} />
    </group>
  )
}

function spot(bright: boolean) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  if (bright) {
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128)
    g.globalCompositeOperation = 'lighter'
    const glow = (x: number, y: number, a: number, b: number, colour: string) => {
      g.save(); g.translate(x, y); g.scale(a, b)
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      r.addColorStop(0, colour); r.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore()
    }
    glow(56, 64, 52, 26, 'rgba(190,140,70,.75)'); glow(60, 64, 34, 15, 'rgba(255,215,150,.5)'); glow(34, 64, 16, 22, 'rgba(255,205,130,.6)')
  } else {
    const r = g.createRadialGradient(64, 64, 20, 64, 64, 64)
    r.addColorStop(0, 'rgba(0,0,0,.92)'); r.addColorStop(.55, 'rgba(0,0,0,.62)'); r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
