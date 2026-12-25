import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { usePlay } from '@/stores/game'
import { sound } from '@/audio/sound'
import { useSettings } from '@/stores/settings'
import { tour } from '@/stores/tour'
import { useView } from '@/stores/view'
import { calm } from '../calm'
import { shake } from '../shake'
import { Blast } from '../effects/Blast'
import { Shards } from '../effects/shards'
import { Taken } from '../effects/Taken'
import { shapesOf, useModel } from '../models'
import type { Passes } from '../passes'
import type { Quality } from '../quality'
import type { Theme } from '../themes/themes'
import { useBoardInput } from './useBoardInput'
import { glassMaterial, newCrack, obsidianMaterial, type Crack } from './glass'
import { Clash } from './Clash'
import { PieceSet, RADIUS, type Look, type Piece } from './PieceSet'

/* Shows the game. It listens to the game's state and never changes it, except to report where the player tapped. */
export function Pieces({ passes, quality, theme }: { passes: Passes; quality: Quality; theme: Theme }) {
  const model = useModel('pieces'), broken = useModel('shards')
  const cracks = useMemo<[Crack, Crack]>(() => [newCrack(), newCrack()], [])
  const glass = useMemo<Look>(() => ({
    plain: glassMaterial(passes.glass, { spread: quality.spread }), cracked: glassMaterial(passes.glass, { spread: quality.spread, crack: cracks[0] }),
  }), [passes, quality.spread, cracks])
  const [set, shards, ghosts, blast, clash] = useMemo(() => {
    const shards = new Shards(), blast = new Blast(), chunks = shapesOf(broken)
    const set = new PieceSet({ ...shapesOf(model), ...chunks }, broken.scene.userData.seeds, glass, { plain: obsidianMaterial(), cracked: obsidianMaterial(cracks[1]) }, cracks)
    set.onMoment = (what, p, push) => {
      const { position, geometry } = p.mesh, major = p.kind === 'q' || p.kind === 'r'
      const at = { pan: position.x * (useView.getState().side === 'w' ? .11 : -.11), low: p.white ? 1 : .8 }
      if (what === 'go') { if (p.kind === 'n' || set.capturing) sound('rush', at) }
      else if (what === 'break') sound(p.white ? 'glass' : 'stone', at)
      else if (what === 'fall') sound('land', { ...at, low: at.low * .72 })
      else if (what === 'land') sound('land', { ...at, low: at.low * (1.12 - RADIUS[p.kind] * .5) })
      else if (what !== 'lift') sound(what, at)
      if (what === 'break' && major) sound('boom', { pan: at.pan })
      if (what === 'break' && !calm()) {
        shards.burst(geometry, p.white, position, push)
        shards.light(position, p.white ? '#dfe6f2' : '#ff6a1e', major ? 5.5 : 4, p.white ? .8 : 1.2)
        shake.now = major ? 1 : .6
      }
      if (what === 'promote') shards.light(position, '#ffc36a', 3.4)
    }
    set.setPosition(usePlay.getState().state.fen)
    return [set, shards, chunks, blast, new Clash(set, shards, blast)] as const
    // the glass can change later without starting again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, broken])

  useLayoutEffect(() => { passes.white = set.white; passes.black = set.black }, [passes, set])
  useEffect(() => { set.useGlass(glass); return () => { glass.plain.dispose(); glass.cracked.dispose() } }, [set, glass])
  useEffect(() => usePlay.subscribe((now, was) => {
    if (now.state.moves !== was.state.moves) {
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
    dt = Math.min(dt, .05) * tour.pace
    const opening = clash.update(dt, set.pace, camera as THREE.PerspectiveCamera)
    if (set.update(dt) || opening) { gl.shadowMap.needsUpdate = true; ground.current?.(set) }
    shards.update(dt * set.pace); blast.update(dt * set.pace, camera)
    if (!set.busy) {
      const { moves, check, result } = usePlay.getState().state, { settled } = useView.getState()
      if (result && result.kind !== 'draw') set.topple(result.winner === 'b')
      if (settled !== moves.length) {
        useView.setState({ settled: moves.length })
        if (moves.length > settled) { if (result && result.kind !== 'resigned') sound(result.kind === 'checkmate' ? 'mate' : 'draw'); else if (check) sound('check') }
      }
    }
  })
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { skygambit: { set, play: usePlay, view: useView, settings: useSettings, camera, gl } }) }, [set, camera, gl])

  return (
    <>
      <primitive object={set.white} />
      <primitive object={set.black} />
      <primitive object={shards.group} />
      <primitive object={blast.group} />
      <Grounding place={ground} set={set} theme={theme} />
      <Taken shapes={ghosts} />
    </>
  )
}

/* Soft shade under every piece, and the light each glass piece gathers and throws across the stone. */
function Grounding({ place, set, theme }: { place: React.RefObject<((set: PieceSet) => void) | null>; set: PieceSet; theme: Theme }) {
  const shade = useRef<THREE.InstancedMesh>(null), light = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(() => ({
    plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shade: new THREE.MeshBasicMaterial({ map: spot(false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    light: new THREE.MeshBasicMaterial({ map: spot(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .34, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  }), [])
  useLayoutEffect(() => {
    const [sx, , sz] = theme.light.at, flat = Math.hypot(sx, sz), dx = sx / flat, dz = sz / flat, { reach, tint } = theme.patch
    const o = new THREE.Object3D(), turn = -Math.atan2(dz, dx)
    parts.light.color.setRGB(...tint)
    place.current = ({ white, black }) => {
      let i = 0, j = 0
      for (const group of [white, black]) for (const mesh of group.children) {
        const p = mesh.userData.piece as Piece | undefined
        if (!p || !mesh.visible) continue        // a flying chunk, or a piece the opening has hidden
        const { x, y, z } = mesh.position, near = mesh.scale.x / (1 + y * 1.1)
        const size = RADIUS[p.kind] * (p.white ? 2.35 : 2.75) * near
        o.position.set(x, .0015, z); o.rotation.y = 0; o.scale.set(size, 1, size); o.updateMatrix()
        shade.current!.setMatrixAt(i++, o.matrix)
        if (!p.white) continue
        o.position.set(x - dx * (reach + y), .002, z - dz * (reach + y)); o.rotation.y = turn; o.scale.set(1.5 * near, 1, near); o.updateMatrix()
        light.current!.setMatrixAt(j++, o.matrix)
      }
      shade.current!.count = i; light.current!.count = j
      shade.current!.instanceMatrix.needsUpdate = light.current!.instanceMatrix.needsUpdate = true
    }
    place.current(set)
  }, [place, set, theme, parts])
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
