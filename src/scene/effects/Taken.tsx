import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Kind } from '@/core/types'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { NAMES } from '../pieces/PieceSet'

const KINDS: Kind[] = ['p', 'n', 'b', 'r', 'q'], ROOM = 30, SIZE = .46, STEP = .46

/* Taken pieces hover beside the board, small, broken and see-through, near the player who took them. */
export function Taken({ shapes }: { shapes: Record<string, THREE.BufferGeometry> }) {
  const tall = useThree((s) => s.size.width / s.size.height < 1.15)       // no room at the sides: they line up in front
  const [group, time, show] = useMemo(() => build(shapes), [shapes])
  useEffect(() => {
    show(tall)
    return useView.subscribe((now, was) => { if (now.settled !== was.settled) show(tall) })
  }, [show, tall])
  // a new game can start with the same number of moves shown
  useEffect(() => usePlay.subscribe((now, was) => { if (now.state.id !== was.state.id) show(tall) }), [show, tall])
  useFrame(({ clock }) => { time.value = clock.elapsedTime })
  return <primitive object={group} />
}

function build(shapes: Record<string, THREE.BufferGeometry>) {
  const time = { value: 0 }, group = new THREE.Group()
  group.name = 'taken'
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { time },
    // info: is it glass, when it appeared, its own rhythm
    vertexShader: `attribute vec3 info; uniform float time; varying vec3 vN, vV; varying float vWhite, vIn;
      void main() {
        vWhite = info.x; vIn = smoothstep(0.0, .9, time - info.y);
        vec3 p = position * mix(1.25, 1.0, vIn);
        float a = sin(time * .35 + info.z) * .35, c = cos(a), s = sin(a);
        mat3 turn = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
        vec4 w = instanceMatrix * vec4(turn * p, 1.0);
        w.y += sin(time * .8 + info.z * 2.0) * .02 - (1.0 - vIn) * .25;
        vec4 mv = viewMatrix * modelMatrix * w; vV = -mv.xyz; vN = mat3(viewMatrix) * turn * normal; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN, vV; varying float vWhite, vIn;
      void main() {
        float face = abs(dot(normalize(vN), normalize(vV))), rim = pow(1.0 - face, 2.2);
        // glass: pale and airy. obsidian: dark smoke with a cooling edge
        vec3 light = mix(vec3(.62, .20, .05) * rim * 1.1, vec3(.62, .62, .60) * (rim * .30 + .012), vWhite);
        float body = mix(.46 + rim * .2, .03 + rim * .10, vWhite);
        gl_FragColor = vec4(light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * vIn, body * vIn);
      }`,
  })
  const pools = Object.fromEntries(KINDS.map((kind) => {
    const shape = shapes[`${NAMES[kind]}_ghost`], info = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3)
    shape.setAttribute('info', info)
    const mesh = new THREE.InstancedMesh(shape, material, ROOM)
    mesh.frustumCulled = false
    mesh.renderOrder = 6
    mesh.count = 0
    group.add(mesh)
    return [kind, { mesh, info }]
  })) as unknown as Record<Kind, { mesh: THREE.InstancedMesh; info: THREE.InstancedBufferAttribute }>

  const o = new THREE.Object3D(), born = new Map<string, number>()
  function show(tall: boolean) {
    const { id, moves } = usePlay.getState().state, seen = moves.slice(0, useView.getState().settled)
    const row = { w: 0, b: 0 }, kept = new Set<string>()
    for (const kind of KINDS) pools[kind].mesh.count = 0
    seen.forEach(({ by, captured }, ply) => {
      if (!captured) return
      const name = `${id} ${ply}`, along = 3.45 - row[by]++ * STEP, near = by === 'w' ? 1 : -1
      if (!born.has(name)) born.set(name, time.value)
      kept.add(name)
      if (tall) o.position.set(along * near, -.12, 5.35 * near)
      else o.position.set(5.35 * near, -.12, along * near)
      o.rotation.y = by === 'w' ? 0 : Math.PI
      o.scale.setScalar(SIZE); o.updateMatrix()
      const { mesh, info } = pools[captured.kind], i = mesh.count++
      mesh.setMatrixAt(i, o.matrix)
      info.setXYZ(i, by === 'b' ? 1 : 0, born.get(name)!, ply * 1.7)
      mesh.instanceMatrix.needsUpdate = info.needsUpdate = true
    })
    for (const name of born.keys()) if (!kept.has(name)) born.delete(name)
  }
  return [group, time, show] as const
}
