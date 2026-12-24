import * as THREE from 'three'
import { AURORA_GLSL, SKIES } from '../themes/skies'
import type { Theme } from '../themes/themes'

/* What the glass and the polished stone reflect: the theme's sky, dark cloud or floor below with ember in it,
   and a few soft light panels that draw the long highlights seen in the references. */
export function buildEnvironment(renderer: THREE.WebGLRenderer, theme: Theme, noise: THREE.Data3DTexture): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene(), aurora = !!theme.clouds?.aurora
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        sun: { value: theme.sun }, noise: { value: noise }, ember: { value: theme.ember },
        cloudLow: { value: new THREE.Vector3(...theme.below.cloud) }, cloudWarm: { value: new THREE.Vector3(...theme.below.warm) },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        precision highp sampler3D;
        varying vec3 vDir; uniform vec3 sun, cloudLow, cloudWarm; uniform float ember; uniform sampler3D noise;
        ${SKIES[theme.name]}
        ${aurora ? AURORA_GLSL : ''}
        void main() {
          vec3 d = normalize(vDir);
          vec3 cloud = mix(cloudLow, cloudWarm, pow(max(dot(d, sun), 0.0), 2.0));
          vec3 glow = vec3(0.88, 0.30, 0.07) * 0.16 * ember * smoothstep(-0.25, -0.9, d.y);
          vec3 sky = skyOf(d, sun);
          ${aurora ? 'sky += auroraOf(d, 0.0, .5) * 1.5;' : ''}
          ${theme.clouds ? '' : 'sky *= mix(1.0, .22, smoothstep(.1, .5, sin(atan(d.x, d.z) * 9.0)) * smoothstep(.62, .40, d.y));       // columns'}
          vec3 c = mix(sky, cloud + glow, smoothstep(0.03, -0.06, d.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  )
  scene.add(dome)

  for (const { color, power, size, at } of theme.panels) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(...size),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    )
    m.position.set(...at)
    m.lookAt(0, 0, 0)
    scene.add(m)
  }

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.012, 0.1, 100)
  pmrem.dispose()
  scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return target
}
