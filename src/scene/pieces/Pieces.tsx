import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { usePlay } from '@/stores/game'
import { Shards } from '../effects/shards'
import { shapesOf } from '../models'
import type { Passes } from '../passes'
import type { Quality } from '../quality'
import { SUN } from '../sky/sky'
import { useBoardInput } from './useBoardInput'
import { glassMaterial, obsidianMaterial } from './glass'
import { PieceSet, RADIUS, type Piece } from './PieceSet'

/* Shows the game. It listens to the game's state and never changes it, except to report where the player tapped. */
export function Pieces({ passes, quality }: { passes: Passes; quality: Quality }) {
  const model = useLoader(GLTFLoader, `${import.meta.env.BASE_URL}models/pieces.glb`)
  const glass = useMemo(() => glassMaterial(passes.glass, { spread: quality.spread }), [passes, quality.spread])
  const [set, shards] = useMemo(() => {
    const shards = new Shards(), set = new PieceSet(shapesOf(model), glass, obsidianMaterial())
    set.onShatter = (...how) => shards.burst(...how)
    set.setPosition(usePlay.getState().state.fen)
    return [set, shards] as const
    // the glass can change later without starting again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model])

  useLayoutEffect(() => { passes.white = set.white; passes.black = set.black }, [passes, set])
  useEffect(() => { set.useGlass(glass); return () => glass.dispose() }, [set, glass])
  useEffect(() => usePlay.subscribe((now, was) => {
    if (now.state !== was.state) {
      const next = now.state.id === was.state.id && now.state.moves.length === was.state.moves.length + 1
      if (next) set.play(now.state.moves.at(-1)!)
      else set.setPosition(now.state.fen)
    }
    if (now.chosen !== was.chosen) set.hold(now.chosen)
  }), [set])
  useBoardInput(set)

  const gl = useThree((s) => s.gl), camera = useThree((s) => s.camera)
  const ground = useRef<(set: PieceSet) => void>(null)
  useFrame((_, dt) => {
    dt = Math.min(dt, .05)
    shards.update(dt)
    if (set.update(dt)) { gl.shadowMap.needsUpdate = true; ground.current?.(set) }
  })
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { skygambit: { set, play: usePlay, camera, gl } }) }, [set, camera, gl])

  return (
    <>
      <primitive object={set.white} />
      <primitive object={set.black} />
      <primitive object={shards.group} />
      <Grounding place={ground} set={set} />
    </>
  )
}

/* Soft shade under every piece, and the light each glass piece gathers and throws across the stone. */
function Grounding({ place, set }: { place: React.RefObject<((set: PieceSet) => void) | null>; set: PieceSet }) {
  const shade = useRef<THREE.InstancedMesh>(null), light = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => ({
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shade: new THREE.MeshBasicMaterial({ map: spot(false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    light: new THREE.MeshBasicMaterial({ map: spot(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .34, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  }), [])
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), turn = -Math.atan2(SUN.z, SUN.x)
    place.current = ({ white, black }) => {
      let i = 0, j = 0
      for (const group of [white, black]) for (const mesh of group.children) {
        const p = mesh.userData.piece as Piece, { x, y, z } = mesh.position, near = 1 / (1 + y * 1.1)
        const size = RADIUS[p.kind] * (p.white ? 2.35 : 2.75) * near
        o.position.set(x, .0015, z); o.rotation.y = 0; o.scale.set(size, 1, size); o.updateMatrix()
        shade.current!.setMatrixAt(i++, o.matrix)
        if (!p.white) continue
        o.position.set(x - SUN.x * (.74 + y), .002, z - SUN.z * (.74 + y)); o.rotation.y = turn; o.scale.set(1.5 * near, 1, near); o.updateMatrix()
        light.current!.setMatrixAt(j++, o.matrix)
      }
      shade.current!.count = i; light.current!.count = j
      shade.current!.instanceMatrix.needsUpdate = light.current!.instanceMatrix.needsUpdate = true
    }
    place.current(set)
  }, [place, set])
  return (
    <group name="grounding">
      <instancedMesh ref={shade} args={[parts.plane, parts.shade, 40]} frustumCulled={false} renderOrder={2} />
      <instancedMesh ref={light} args={[parts.plane, parts.light, 20]} frustumCulled={false} renderOrder={3} />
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
