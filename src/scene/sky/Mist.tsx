import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BOARD_HALF } from '../board/size'
import type { Theme } from '../themes/themes'

const LAYERS = 6

/* Thin cloud that spills over the frame and curls away. A few see-through sheets, so pieces stand in front of it properly. */
export function Mist({ noise, look }: { noise: THREE.Data3DTexture; look: Theme['mist'] }) {
  const mesh = useMemo(() => {
    const shape = new THREE.Shape(), hole = new THREE.Path(), o = BOARD_HALF + 1.5, i = 3.75
    shape.moveTo(-o, -o).lineTo(o, -o).lineTo(o, o).lineTo(-o, o).closePath()
    hole.moveTo(-i, -i).lineTo(-i, i).lineTo(i, i).lineTo(i, -i).closePath()
    shape.holes.push(hole)
    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { noise: { value: noise }, time: { value: 0 }, amount: { value: look.amount }, cool: { value: new THREE.Vector3(...look.cool) }, warm: { value: new THREE.Vector3(...look.warm) } },
      vertexShader: `out vec3 vP; out float vK;
        void main() { vK = float(gl_InstanceID) / ${LAYERS}.0; vP = vec3(position.x, .012 + vK * .30, position.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `precision highp sampler3D; in vec3 vP; in float vK; layout(location = 0) out vec4 pc; uniform sampler3D noise; uniform float time, amount; uniform vec3 cool, warm;
        void main() {
          vec2 q = abs(vP.xz) - ${BOARD_HALF.toFixed(2)};
          float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
          vec2 out1 = normalize(vP.xz + 1e-4);
          // the pattern slides inwards over the edge and rolls as it goes
          vec3 w = vec3(vP.xz - out1 * -time * .035, vP.y * .8 - time * .02).xzy;
          float big = texture(noise, w * .115).r, fine = texture(noise, w * vec3(.42, .8, .42) + big * .25).g;
          float bank = smoothstep(.47, .72, big + (fine - .5) * .48);
          float reach = smoothstep(-.42, .05, d) * smoothstep(1.5, .3, d);
          float a = bank * reach * pow(1.0 - vK, 1.4) * smoothstep(vK * .9, vK * .9 + .5, bank) * .26 * amount;
          if (a < .004) discard;
          vec3 c = mix(cool, warm, smoothstep(-.25, .25, d) * smoothstep(1.0, .2, d) * .45);
          pc = vec4(c, a);
          #ifdef TONE_MAPPING
            pc.rgb = toneMapping(pc.rgb);
          #endif
          pc = linearToOutputTexel(pc);
        }`,
    })
    const m = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), material, LAYERS)
    m.frustumCulled = false
    m.renderOrder = 900
    m.name = 'mist'
    return m
  }, [noise, look])
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose() }, [mesh])
  useFrame((s) => { mesh.material.uniforms.time.value = s.clock.elapsedTime })
  return <primitive object={mesh} />
}
