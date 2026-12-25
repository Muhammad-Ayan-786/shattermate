import * as THREE from 'three'
import { AURORA_GLSL, SKIES } from '../themes/skies'
import type { Theme } from '../themes/themes'

/* What the glass and the polished stone reflect: the theme's sky, dark cloud or floor below with ember in it,
   and a few soft light panels that draw the long highlights seen in the references. */
export class Surroundings {
  texture: THREE.Texture                  // empty until it is drawn, but already of the right kind for preparing the materials
  private made: THREE.WebGLRenderTarget
  private scene: THREE.Scene
  private maker: THREE.PMREMGenerator
  private dry = true

  constructor(gl: THREE.WebGLRenderer, theme: Theme, noise: THREE.Data3DTexture) {
    this.scene = panorama(theme, noise)
    // the first run draws nothing: it only has the drawing programs made, which would otherwise hold up the page
    this.maker = new THREE.PMREMGenerator(Object.create(gl, {
      render: { value: (scene: THREE.Scene, camera: THREE.Camera) => { if (this.dry) gl.compile(scene, camera); else gl.render(scene, camera) } },
    }))
    this.made = this.run()
    this.texture = this.made.texture
  }

  draw() {
    this.dry = false
    const empty = this.made
    this.made = this.run()
    this.texture = this.made.texture
    empty.dispose()
    this.tidy()
  }

  private run() { return this.maker.fromScene(this.scene, 0.012, 0.1, 100) }
  private tidy() {
    this.maker.dispose()
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose() } })
  }

  dispose() { this.made.dispose(); if (this.dry) this.tidy() }
}

function panorama(theme: Theme, noise: THREE.Data3DTexture): THREE.Scene {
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

  return scene
}
