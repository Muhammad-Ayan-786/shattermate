import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/* A few sparks lifting off the ember glow. */
export function Sparks({ count = 46 }) {
  const points = useMemo(() => {
    const seeds = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      const side = i % 4, along = Math.random() * 11 - 5.5, off = 4.9 + Math.random() * 1.5
      seeds.set([side < 2 ? along : side === 2 ? off : -off, side < 2 ? (side ? off : -off) : along, Math.random(), Math.random()], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
    const p = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, size: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float time, size; varying float a;
        void main() { float k = fract(seed.z + time * (.018 + seed.w * .02));
          vec3 p = vec3(seed.x + sin(time * .3 + seed.w * 20.0) * .25, -.75 + k * 2.6, seed.y + cos(time * .24 + seed.z * 20.0) * .25);
          a = smoothstep(0.0, .15, k) * smoothstep(1.0, .35, k); vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv; gl_PointSize = size * (.018 + seed.w * .022) / -mv.z; }`,
      fragmentShader: `varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.0;
        gl_FragColor = vec4(vec3(1.0, .22, .03) * 1.5, a * exp(-d * d * 4.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }))
    p.frustumCulled = false
    p.renderOrder = 1001
    return p
  }, [count])
  useEffect(() => () => { points.geometry.dispose(); points.material.dispose() }, [points])
  useFrame(({ clock, gl, camera }) => {
    const u = points.material.uniforms
    u.time.value = clock.elapsedTime + 20
    u.size.value = gl.domElement.height * camera.projectionMatrix.elements[5]
  })
  return <primitive object={points} />
}
