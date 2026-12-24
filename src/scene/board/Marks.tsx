import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Square } from '@/core/types'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { calm } from '../calm'
import { placeX, placeZ } from '../squares'

const ROOM = 48
const TRAIL = 0, STOOD = 1, CHECK = 2, CHOSEN = 3, GO = 4, TAKE = 5, CURSOR = 6, POINT = 7, ARROW = 8
type Shown = ReturnType<typeof usePlay.getState>

/* Light lying on the stone: the last move, the king in check, the chosen piece and where it may go. All drawn at once. */
export function Marks() {
  const marks = useMemo(build, [])
  useEffect(() => {
    marks.show(usePlay.getState())
    const stop = useView.subscribe((now, was) => { if (now.settled !== was.settled) marks.show(usePlay.getState()) })
    const stopPlay = usePlay.subscribe((now, was) => {
      if (now.state !== was.state || now.options !== was.options || now.hint !== was.hint || now.cursor !== was.cursor || now.chosen !== was.chosen) marks.show(now)
    })
    return () => { stop(); stopPlay() }
  }, [marks])
  useFrame((s) => { marks.time.value = s.clock.elapsedTime })
  return <primitive object={marks.mesh} />
}

function build() {
  const time = { value: 0 }
  const shape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const info = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage)
  shape.setAttribute('info', info)                    // kind, moment it appeared, width, length
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { time, still: { value: calm() ? 1 : 0 } },
    vertexShader: `attribute vec4 info; varying vec2 vP; varying vec4 vInfo;
      void main() { vInfo = info; vP = position.xz * info.zw; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vP; varying vec4 vInfo; uniform float time, still;
      const vec3 GOLD = vec3(.60, .355, .105), EMBER = vec3(.88, .135, .018), RED = vec3(1.0, .045, .02), IVORY = vec3(.85, .79, .67);
      float line(float d, float w) { float a = fwidth(d); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
      float glow(float d, float w) { return exp(-d * d / (w * w)); }
      float box(vec2 p, float h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        float kind = vInfo.x + .5, age = time - vInfo.y, in1 = smoothstep(0.0, .28, age), r = length(vP);
        vec3 c = GOLD; float a = 0.0, light = 0.0, dark = 0.0;     // a covers the stone, light is added to it, dark shades it
        if (kind < 1.0) {                                          // the path of the last move, brighter towards where it ended
          float k = vP.y / vInfo.w + .5;
          float body = glow(vP.x, .085) * smoothstep(0.0, .35, k) * smoothstep(1.0, .94, k);
          a = body * (.10 + .34 * k); light = a * .4;
        } else if (kind < 2.0) {                                   // the two squares of the last move
          float d = box(vP, .455, .05);
          a = line(d, .010) * .62 + .10 * smoothstep(.01, -.01, d); dark = glow(d, .035) * .3;
        } else if (kind < 3.0) {                                   // king in check
          float beat = mix(.5 + .5 * sin(age * 4.4 - 1.2), .8, still);
          c = RED;
          a = glow(r, .62) * (.42 + .50 * beat) + line(r - .455, .018) * .9;
          light = glow(r - .455, .16) * (.35 + .75 * beat);
        } else if (kind < 4.0) {                                   // chosen piece
          a = line(r - .445, .020) + glow(r - .445, .07) * .35 + smoothstep(.45, .30, r) * .22; light = glow(r - .445, .10) * .45; dark = glow(r - .445, .06) * .5;
        } else if (kind < 5.0) {                                   // may go here
          float g = r / mix(.72, 1.0, in1);
          a = line(g - .235, .020) + glow(g - .235, .055) * .35 + smoothstep(.058, .040, g) * .95;
          light = glow(g - .235, .10) * .22; dark = (glow(g - .235, .060) + glow(g, .07)) * .75;
        } else if (kind < 6.0) {                                   // may capture here: ember, wider and broken into four
          float g = r / mix(.86, 1.0, in1), turn = abs(fract(atan(vP.y, vP.x) / 1.5707963 + .5) - .5);
          float gap = smoothstep(.055, .085, .5 - turn);
          c = EMBER;
          a = line(g - .452, .026) * gap + glow(g - .452, .07) * .4 * gap + smoothstep(.45, .1, g) * .16; light = glow(g - .452, .13) * .6; dark = glow(g - .452, .06) * .5 * gap;
        } else if (kind > 8.0) {                                   // the move pointed out: a line with a head
          float y = vP.y + vInfo.w * .5, end = vInfo.w - y;
          float shaft = smoothstep(.034, .018, abs(vP.x)) * smoothstep(.42, .50, y) * smoothstep(.30, .33, end);
          float head = smoothstep(.0, .025, end * .52 - abs(vP.x) - .02) * smoothstep(.36, .33, end);
          c = IVORY; a = max(shaft, head) * .92; dark = max(glow(vP.x, .10) * smoothstep(.40, .50, y) * smoothstep(.0, .3, end), head) * .55; light = a * .12;
        } else if (kind > 7.0) {                                   // the piece pointed out
          c = IVORY;
          a = line(r - .445, .022) + glow(r - .445, .08) * .35; light = glow(r - .445, .10) * .35; dark = glow(r - .445, .06) * .5;
        } else {                                                   // keyboard marker: four ivory corners
          float d = box(vP, .425, .02);
          c = IVORY; a = line(d, .020) * step(.24, min(abs(vP.x), abs(vP.y))); dark = glow(d, .05) * .6 * step(.24, min(abs(vP.x), abs(vP.y)));
        }
        a = min(a, 1.0) * in1; light *= in1; dark *= in1;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * (a + light * .5), max(a, dark * .75));
      }`,
  })
  const mesh = new THREE.InstancedMesh(shape, material, ROOM)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.name = 'marks'
  mesh.count = 0

  const o = new THREE.Object3D(), born = new Map<string, number>()
  function show({ state, chosen, options, cursor, hint }: Shown) {
    let i = 0
    const kept = new Set<string>()
    const put = (kind: number, x: number, z: number, w: number, l: number, turn = 0) => {
      const name = `${kind} ${x} ${z} ${state.id} ${kind < CHOSEN ? state.moves.length : chosen}`
      if (!born.has(name)) born.set(name, time.value)
      kept.add(name)
      o.position.set(x, .004, z); o.rotation.y = turn; o.scale.set(w, 1, l); o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      info.setXYZW(i++, kind, born.get(name)!, w, l)
    }
    const on = (kind: number, square: Square, size = 1) => put(kind, placeX(square), placeZ(square), size, size)
    const last = state.moves.at(-1)
    if (last) {
      const x0 = placeX(last.from), z0 = placeZ(last.from), x1 = placeX(last.to), z1 = placeZ(last.to)
      put(TRAIL, (x0 + x1) / 2, (z0 + z1) / 2, .6, Math.hypot(x1 - x0, z1 - z0), Math.atan2(x1 - x0, z1 - z0))
      on(STOOD, last.from); on(STOOD, last.to)
    }
    if (state.check && useView.getState().settled >= state.moves.length) on(CHECK, state.check, 1.7)      // once the piece giving it has arrived
    if (chosen) on(CHOSEN, chosen, 1.1)
    for (const { to, captures } of options) on(captures ? TAKE : GO, to, 1.1)
    if (cursor) on(CURSOR, cursor)
    if (hint) {
      on(POINT, hint.from, 1.1)
      if (hint.to) {
        const x0 = placeX(hint.from), z0 = placeZ(hint.from), x1 = placeX(hint.to), z1 = placeZ(hint.to)
        put(ARROW, (x0 + x1) / 2, (z0 + z1) / 2, .6, Math.hypot(x1 - x0, z1 - z0), Math.atan2(x1 - x0, z1 - z0))
      }
    }
    for (const name of born.keys()) if (!kept.has(name)) born.delete(name)
    mesh.count = i
    mesh.instanceMatrix.needsUpdate = info.needsUpdate = true
  }
  return { mesh, time, show }
}
