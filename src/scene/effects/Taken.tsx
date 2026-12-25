import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Kind, Side } from '@/core/types'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { calm } from '../calm'
import { NAMES, RADIUS } from '../pieces/PieceSet'

const KINDS: Kind[] = ['q', 'r', 'b', 'n', 'p'], ROOM = 30
const SIZE = .60, OUT = 5.70, HIGH = -.16, NEAR = 4.1          // how large, how far from the middle, how high, and where the row begins
const DEEP = .60, RIM = .028
const GAP = .07, APART = .10                                    // between two pieces, and between two kinds

/* Taken pieces stand beside the board on a slim ledge, near the player who took them, the most valuable first.
   The ledge grows with the row. */
export function Taken({ shapes }: { shapes: Record<string, THREE.BufferGeometry> }) {
  const tall = useThree((s) => s.size.width / s.size.height < 1.15)       // no room at the sides: they line up in front
  const it = useMemo(() => new Ledges(shapes), [shapes])
  useEffect(() => {
    it.show(tall, true)
    return useView.subscribe((now, was) => { if (now.settled !== was.settled) it.show(tall, now.settled < was.settled) })
  }, [it, tall])
  // a new game can start with the same number of moves shown
  useEffect(() => usePlay.subscribe((now, was) => { if (now.state.id !== was.state.id) it.show(tall, true) }), [it, tall])
  useEffect(() => () => it.dispose(), [it])
  useFrame((_, dt) => it.update(Math.min(dt, .05)))
  return <primitive object={it.group} />
}

type Standing = { ply: number; kind: Kind; by: Side; at: number; to: number; born: number }

class Ledges {
  readonly group = new THREE.Group()
  private pools: Record<Side, Record<Kind, THREE.InstancedMesh>>
  private slabs: Record<Side, THREE.Group>
  private long = { w: 0, b: 0 }
  private want = { w: 0, b: 0 }
  private all: Standing[] = []
  private game = ''
  private tall = false
  private moving = true
  private stone = new THREE.MeshPhysicalMaterial({ color: '#060607', roughness: .16, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.2 })
  private marble = new THREE.MeshPhysicalMaterial({ color: '#b9b2a4', roughness: .22, clearcoat: .6, clearcoatRoughness: .08, envMapIntensity: .8 })
  private gold = new THREE.MeshStandardMaterial({ color: '#c6a15b', roughness: .28, metalness: 1, envMapIntensity: 1.7, emissive: '#c6a15b', emissiveIntensity: .10 })
  private obsidian = new THREE.MeshPhysicalMaterial({ color: '#09090a', roughness: .12, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.7 })
  private glass = clear()
  private o = new THREE.Object3D()

  constructor(shapes: Record<string, THREE.BufferGeometry>) {
    this.group.name = 'taken'
    // a plate of stone lying in a thin tray of gold
    const plate = new THREE.BoxGeometry(1, .05, DEEP), tray = new THREE.BoxGeometry(1, .055, DEEP + RIM * 2), foot = new THREE.BoxGeometry(1, .05, DEEP - .08)
    const make = (stone: THREE.Material) => {
      const g = new THREE.Group().add(new THREE.Mesh(plate, stone), new THREE.Mesh(tray, this.gold), new THREE.Mesh(foot, this.stone))
      g.children[1].position.y = -.012; g.children[2].position.y = -.06
      this.group.add(g)
      return g
    }
    // whoever took them: White's row holds obsidian, Black's holds glass
    const pool = (by: Side) => Object.fromEntries(KINDS.map((kind) => {
      const mesh = new THREE.InstancedMesh(shapes[`${NAMES[kind]}_ghost`], by === 'w' ? this.obsidian : this.glass, ROOM / 2) as THREE.InstancedMesh
      mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 6
      this.group.add(mesh)
      return [kind, mesh]
    })) as unknown as Record<Kind, THREE.InstancedMesh>
    this.slabs = { w: make(this.marble), b: make(this.stone) }
    this.pools = { w: pool('w'), b: pool('b') }
  }

  /* Works out who stands where. `now`: without moving there. */
  show(tall: boolean, now: boolean) {
    const { id, moves } = usePlay.getState().state, seen = moves.slice(0, useView.getState().settled)
    if (this.game !== id) { this.all = []; this.game = id; now = true }
    const old = new Map(this.all.map((s) => [s.ply, s]))
    this.all = seen.flatMap(({ by, captured }, ply) => (captured ? [old.get(ply) ?? { ply, kind: captured.kind, by, at: NaN, to: 0, born: now ? 1 : 0 }] : []))
    for (const by of ['w', 'b'] as const) {
      let along = 0
      for (const kind of KINDS) {
        const row = this.all.filter((s) => s.by === by && s.kind === kind), half = RADIUS[kind] * SIZE
        if (row.length && along) along += APART
        for (const s of row) { s.to = along + half; along += half * 2 + GAP; if (now || Number.isNaN(s.at)) s.at = s.to }
      }
      this.want[by] = along ? along + .16 : 0
      if (now) this.long[by] = this.want[by]
    }
    this.tall = tall; this.moving = true
  }

  update(dt: number) {
    if (!this.moving) return
    this.moving = false
    const k = calm() ? 1 : 1 - Math.exp(-dt * 7), { o, tall } = this, count: Record<string, number> = {}
    for (const by of ['w', 'b'] as const) {
      const gap = this.want[by] - this.long[by]
      this.long[by] += gap * k
      if (Math.abs(gap) > .002) this.moving = true
      const { slabs: { [by]: slab }, long: { [by]: long } } = this, sign = by === 'w' ? 1 : -1, middle = (NEAR + .1 - long / 2) * sign
      slab.visible = long > .02
      slab.position.set(tall ? middle : OUT * sign, HIGH - .025, tall ? OUT * sign : middle)
      slab.rotation.y = tall ? 0 : Math.PI / 2
      slab.children[0].scale.x = Math.max(long, .001); slab.children[1].scale.x = long + RIM * 2; slab.children[2].scale.x = Math.max(long - .08, .001)
    }
    for (const s of this.all) {
      const sign = s.by === 'w' ? 1 : -1
      s.at += (s.to - s.at) * k
      s.born = calm() ? 1 : Math.min(1, s.born + dt / .8)
      if (s.born < 1 || Math.abs(s.to - s.at) > .002) this.moving = true
      const u = 1 - (1 - s.born) ** 3, along = (NEAR - s.at) * sign
      o.position.set(tall ? along : OUT * sign, HIGH + (1 - u) * .7, tall ? OUT * sign : along)
      o.rotation.y = (s.kind === 'n' ? sign * (tall ? .3 : 1.1) : 0) + (1 - u) * 2.4
      o.scale.setScalar(SIZE * Math.min(1, .2 + u)); o.updateMatrix()
      const mesh = this.pools[s.by][s.kind], i = count[s.by + s.kind] ?? 0
      count[s.by + s.kind] = i + 1
      mesh.setMatrixAt(i, o.matrix); mesh.instanceMatrix.needsUpdate = true
    }
    for (const by of ['w', 'b'] as const) for (const kind of KINDS) this.pools[by][kind].count = count[by + kind] ?? 0
  }

  dispose() {
    for (const m of [this.stone, this.marble, this.gold, this.obsidian, this.glass]) m.dispose()
    for (const m of this.slabs.w.children as THREE.Mesh[]) m.geometry.dispose()
    for (const by of ['w', 'b'] as const) for (const kind of KINDS) this.pools[by][kind].dispose()
  }
}

/* Small glass: clear where one looks straight through it, bright along every edge. */
function clear() {
  const m = new THREE.MeshStandardMaterial({ color: '#e9eef2', roughness: .06, metalness: .92, envMapIntensity: 1.7, transparent: true })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 1.6);
      diffuseColor.a = .34 + .62 * edge;
      outgoingLight += vec3(.05, .055, .06) + vec3(.30, .32, .34) * edge * edge;
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'taken-glass'
  return m
}
