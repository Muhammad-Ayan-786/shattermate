import * as THREE from 'three'

export const SUN = new THREE.Vector3(-0.92, 0.2, -0.40).normalize()

/* The dusk sky, shared by the clouds, the backdrop and the reflections in the glass. */
export const SKY_GLSL = /* glsl */ `
  vec3 duskSky(vec3 d, vec3 sun) {
    float up = max(d.y, 0.0);
    float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(sun.x, 0.0, sun.z))), 0.0);
    vec3 zenith  = vec3(0.011, 0.032, 0.060);
    vec3 middle  = vec3(0.036, 0.098, 0.160);
    vec3 horizon = mix(vec3(0.105, 0.205, 0.285), vec3(0.78, 0.44, 0.19), pow(toSun, 7.0));
    vec3 c = mix(middle, zenith, smoothstep(0.08, 0.75, up));
    c = mix(horizon, c, smoothstep(0.0, mix(0.12, 0.17, pow(toSun, 2.0)), up));
    float s = max(dot(d, sun), 0.0);
    c += vec3(1.0, 0.74, 0.42) * (pow(s, 60.0) * 0.16 + pow(s, 500.0) * 1.6);
    return c;
  }
`

/* What the glass and the polished stone reflect: dusk sky, dark cloud, ember below,
   and three soft light panels that draw the long highlights seen in the references. */
export function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene()
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: SUN } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform vec3 sun;
        ${SKY_GLSL}
        void main() {
          vec3 d = normalize(vDir);
          vec3 cloud = mix(vec3(0.050, 0.066, 0.074), vec3(0.150, 0.110, 0.070), pow(max(dot(d, sun), 0.0), 2.0));
          vec3 ember = vec3(0.88, 0.30, 0.07) * 0.16 * smoothstep(-0.25, -0.9, d.y);
          vec3 c = mix(duskSky(d, sun), cloud + ember, smoothstep(0.03, -0.06, d.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  )
  scene.add(dome)

  const panel = (color: string, power: number, w: number, h: number, pos: [number, number, number]) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    )
    m.position.set(...pos)
    m.lookAt(0, 0, 0)
    scene.add(m)
  }
  panel('#ffe2b8', 7, 5, 15, [-27, 11, -9])   // the low sun, stretched tall
  panel('#f3efe6', 3.4, 13, 5, [12, 24, 12])   // soft light overhead
  panel('#cfd8d8', 1.5, 3.5, 18, [25, 9, 3])   // thin cool edge light on the right

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.012, 0.1, 100)
  pmrem.dispose()
  scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return target.texture
}
