import * as THREE from 'three'
import { calm } from '../calm'
import { AURORA_GLSL, SKIES, STARS_GLSL } from '../themes/skies'
import type { Theme } from '../themes/themes'
import { BOARD_DEPTH, BOARD_HALF } from '../board/size'

const H = BOARD_HALF.toFixed(2), H2 = (BOARD_HALF + 0.4).toFixed(2)

type Air = NonNullable<Theme['clouds']>
const v3 = (c: readonly number[]) => `vec3(${c.map((n) => n.toFixed(4)).join(', ')})`

const march = (theme: Theme, air: Air) => /* glsl */ `
  precision highp float; precision highp sampler3D;
  layout(location = 0) out vec4 oBack;    // sky and cloud with no board in the way. Alpha: how much sky shows through
  layout(location = 1) out vec4 oFront;   // only the cloud between the camera and the board
  in vec2 vUv;
  uniform sampler3D noise; uniform sampler2D prevBack, prevFront;
  uniform mat4 clipToWorld; uniform vec3 eye, sun; uniform float time, seed, keep;
  ${SKIES[theme.name]}
  ${air.aurora ? AURORA_GLSL : ''}

  float boxDist(vec2 p) { vec2 q = abs(p) - ${H}; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }

  // height of the cloud above p.y (positive = inside)
  float cloud(vec3 p, bool fine) {
    float r = length(p.xz), far = smoothstep(9.0, 46.0, r);
    vec3 w = p + vec3(time * .05, 0.0, time * .03);
    float roll = textureLod(noise, vec3(w.x, 3.7, w.z) * .021, 0.0).r;
    float tall = textureLod(noise, vec3(w.x + 31.0, 9.0, w.z) * .0085, 0.0).r;
    float top = -1.55 + roll * 2.0 + far * (max(tall - .42, 0.0) * 17.0 - .6);
    float d = boxDist(p.xz);
    top = mix(min(top, -.30 + max(d, 0.0) * .20), top, smoothstep(1.0, 6.0, d));
    top = mix(top, -.62, smoothstep(2.4, .1, d) * .74);   // cloud laps against the sides of the board
    ${air.gaps ? `float gap = textureLod(noise, vec3(w.x + 7.0, 21.0, w.z) * .0125, 0.0).r;
    top -= 9.0 * smoothstep(.56, .40, gap) * smoothstep(1.2, 4.5, d) * (1.0 - far);` : ''}
    float s = top - p.y;
    if (s < -1.6 - far * 3.0) return -1.0;
    float puff = textureLod(noise, w * vec3(.082, .098, .082), 0.0).r;
    s += (puff - .56) * mix(1.75, 4.6, far);
    if (fine) s -= (1.0 - textureLod(noise, w * mix(.37, .27, far) + vec3(0.0, time * .006, 0.0), 0.0).g) * mix(.66, .95, far);
    if (d < .25) s = min(s, (-.10 - p.y) * 2.0);
    ${air.gaps ? 's = min(s, p.y + 4.4 + far * 20.0);' : ''}
    return s;
  }

  void main() {
    vec4 h = clipToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 dir = normalize(h.xyz / h.w - eye);

    // where the ray meets the board; rays that miss split at their closest point instead
    vec3 lo = (vec3(-${H}, -${BOARD_DEPTH.toFixed(2)}, -${H}) - eye) / dir, hi = (vec3(${H}, 0.0, ${H}) - eye) / dir;
    vec3 a = min(lo, hi), b = max(lo, hi);
    float tIn = max(max(a.x, a.y), a.z), tOut = min(min(b.x, b.y), b.z);
    // a ray that only just misses uses a slightly larger box, so the board's outline stays clean
    vec3 lo2 = (vec3(-${H2}, -${(BOARD_DEPTH + 0.4).toFixed(2)}, -${H2}) - eye) / dir, hi2 = (vec3(${H2}, 0.4, ${H2}) - eye) / dir;
    vec3 a2 = min(lo2, hi2), b2 = max(lo2, hi2);
    float in2 = max(max(a2.x, a2.y), a2.z), out2 = min(min(b2.x, b2.y), b2.z);
    float split = tIn < tOut && tOut > 0.0 ? tIn : in2 < out2 && out2 > 0.0 ? in2 + .4 : max(dot(-eye, dir), 0.0);

    vec3 sky = skyOf(dir, sun);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + seed * .61803399);
    float t = eye.y > 7.0 && dir.y < 0.0 ? (7.0 - eye.y) / dir.y : 0.4;
    t += grain * max(.16, t * .045);
    vec3 col = vec3(0.0); float T = 1.0; vec4 front = vec4(0.0); bool passed = false;
    float cosSun = dot(dir, sun);
    float rimLight = .10 + 1.15 * pow(max(cosSun, 0.0), 6.0);

    for (int i = 0; i < 72; i++) {
      vec3 p = eye + dir * t;
      if (!passed && t > split) { front = vec4(col, 1.0 - T); passed = true; }
      ${air.gaps ? 'if (dir.y < -.12 && p.y < -5.2 && t > split) break;' : ''}
      if (T < .02 || t > 150.0 || (dir.y > 0.0 && p.y > 8.5)) break;
      float s = cloud(p, true);
      float dt = max(.15, t * .042);
      if (s > 0.0) {
        float far = smoothstep(9.0, 46.0, length(p.xz));
        float dens = min(s * 2.2, 1.7) / (1.0 + far * 1.4);
        dens *= mix(1.0, smoothstep(-.1, 1.9, boxDist(p.xz)) * .85 + .15, smoothstep(-1.0, -.55, p.y));   // thin where it touches the carving
        float reach = mix(.55, 2.2, far);
        float s1 = max(cloud(p + sun * reach, false), 0.0), s2 = max(cloud(p + sun * reach * 2.6, false), 0.0);
        float lit = exp(-(s1 * 1.5 + s2 * .75) / (1.0 + far * 1.6));
        float open = exp(-s * mix(.85, .38, far));
        vec3 c = ${v3(air.shade)} * (.09 + .91 * open * open) + ${v3(air.lit)} * lit + ${v3(air.edge)} * lit * rimLight;
        ${air.aurora ? 'c += vec3(.045, .118, .074) * open * (.05 + .95 * smoothstep(.48, .70, textureLod(noise, vec3(p.xz * .013 + vec2(time * .0022, 0.0), .37 + time * .0012), 0.0).r));' : ''}
        // ember glow: strongest in the cloud pressed against the lower edge of the board
        float d = boxDist(p.xz);
        if (d < 5.0) {
          vec2 e = abs(p.x) > abs(p.z) ? vec2(p.z, 0.0) : vec2(p.x, 0.0);
          float beat = .45 + .55 * pow(.5 + .5 * sin(e.x * 3.1416 + (abs(p.x) > abs(p.z) ? 1.2 : 0.0)), 2.0);
          float near = exp(-abs(d) * 2.7) * exp(-pow((p.y + .78) / .62, 2.0));
          float wide = exp(-max(d, 0.0) * .62) * exp(-pow((p.y + 1.0) / 1.1, 2.0));
          c += vec3(1.0, .34, .070) * near * beat * ${(1.25 * theme.ember).toFixed(3)} + vec3(.80, .26, .070) * wide * ${(.05 * theme.ember).toFixed(4)};
        }
        // distance melts into the horizon
        float haze = 1.0 - exp(-max(t - 20.0, 0.0) * .0095);
        c = mix(c, skyOf(normalize(vec3(dir.x, .035, dir.z)), sun) * .42, haze);
        float k = 1.0 - exp(-dens * dt * 2.6);
        col += c * k * T; T *= 1.0 - k;
      } else if (s < -.6) dt *= 1.5;
      t += dt;
    }
    if (!passed) front = vec4(col, 1.0 - T);
    if (dir.y < 0.0) sky = mix(sky, skyOf(normalize(vec3(dir.x, .035, dir.z)), sun) * .46, smoothstep(0.0, -.05, dir.y));
    ${air.gaps ? 'sky = mix(sky, vec3(.0022, .0062, .0105), smoothstep(-.06, -.30, dir.y));' : ''}
    ${air.aurora ? 'if (T > .02) sky += auroraOf(dir, time, grain);' : ''}
    vec4 back = vec4(col + sky * T, T);
    oBack = mix(back, textureLod(prevBack, vUv, 0.0), keep);
    oFront = mix(front, textureLod(prevFront, vUv, 0.0), keep);
  }
`

export async function loadNoise(url = `${import.meta.env.BASE_URL}textures/cloud-noise.bin`): Promise<THREE.Data3DTexture> {
  const reply = await fetch(url)
  if (!reply.ok) throw new Error(`Could not load ${url}`)
  const bytes = new Uint8Array(await reply.arrayBuffer())
  const n = Math.round(Math.cbrt(bytes.length / 2))
  const noise = new THREE.Data3DTexture(bytes, n, n, n)
  noise.format = THREE.RGFormat
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping
  noise.minFilter = noise.magFilter = THREE.LinearFilter
  noise.unpackAlignment = 1
  noise.needsUpdate = true
  return noise
}

/* The sea of cloud. It is marched at low resolution and builds up over a few frames. */
export class Clouds {
  readonly back: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  readonly front: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private read = target()
  private write = target()
  private pass: THREE.ShaderMaterial
  private scene = new THREE.Scene()
  private flat = new THREE.Camera()
  private last = new THREE.Matrix4()
  private fresh = true
  private frame = 0
  private tick = 0
  private settled = 0

  constructor(noise: THREE.Data3DTexture, theme: Theme, air: Air) {
    const quad = new THREE.PlaneGeometry(2, 2)
    this.pass = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: {
        noise: { value: noise }, prevBack: { value: null }, prevFront: { value: null }, clipToWorld: { value: new THREE.Matrix4() },
        eye: { value: new THREE.Vector3() }, sun: { value: theme.sun }, time: { value: 0 }, seed: { value: 0 }, keep: { value: 0 },
      },
      vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: march(theme, air),
    })
    const mesh = new THREE.Mesh(quad, this.pass)
    mesh.frustumCulled = false
    this.scene.add(mesh)
    this.back = screen(quad, false, air, this.pass.uniforms)
    this.front = screen(quad, true, air, this.pass.uniforms)
  }

  resize(w: number, h: number) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h))
    if (this.read.width === w && this.read.height === h) return
    this.read.setSize(w, h); this.write.setSize(w, h)
    this.fresh = true
  }

  prepare(renderer: THREE.WebGLRenderer) { renderer.setRenderTarget(this.write); renderer.compile(this.scene, this.flat) }

  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, time: number) {
    this.tick++
    const u = this.pass.uniforms
    const view = u.clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    const moved = !this.last.equals(view)
    this.back.material.uniforms.twinkle.value = calm() ? 0 : time
    if (!moved && !this.fresh && this.settled > 14 && this.tick % 3) return   // at rest: cloud drifts slowly enough to skip
    this.settled = moved ? 0 : this.settled + 1
    this.last.copy(view)
    u.eye.value.setFromMatrixPosition(camera.matrixWorld)
    u.time.value = time
    u.seed.value = this.frame++ % 64
    u.keep.value = this.fresh ? 0 : moved ? 0.55 : this.settled > 14 ? 0.86 : 0.9
    this.fresh = false
    u.prevBack.value = this.read.textures[0]
    u.prevFront.value = this.read.textures[1]
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.write)
    renderer.render(this.scene, this.flat)
    renderer.setRenderTarget(before)
    this.back.material.uniforms.map.value = this.write.textures[0]
    this.front.material.uniforms.map.value = this.write.textures[1]
    const swap = this.read; this.read = this.write; this.write = swap
  }

  dispose() { this.read.dispose(); this.write.dispose(); this.pass.dispose(); this.back.material.dispose(); this.front.material.dispose(); this.back.geometry.dispose() }
}

/* Stars, and a moon, seen only where the cloud lets them through. */
const NIGHT = (air: Air) => /* glsl */ `
      vec4 h = clipToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 d = normalize(h.xyz / h.w - eye);
      float clear = smoothstep(.55, 1.0, gl_FragColor.a);
      vec3 far = starsAt(d, twinkle, ${air.stars.toFixed(2)}) * smoothstep(.0, .09, abs(d.y)) * clear;
      ${air.moon ? `
      float m = length(d - sun) / .031;
      if (m < 1.06) {
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), sun)), up = cross(sun, side);
        vec2 q = vec2(dot(d, side), dot(d, up)) / .031;
        float seas = texture(noise, vec3(q * .17 + .21, .4)).r, rough = texture(noise, vec3(q * .55, .1)).g;
        float face = mix(.50, 1.0, smoothstep(.40, .66, seas + (rough - .5) * .16)) * (.80 + .20 * sqrt(max(1.0 - m * m, 0.0)));
        float disc = smoothstep(1.0 + fwidth(m), 1.0 - fwidth(m), m);
        far = mix(far, vec3(1.0, .985, .94) * face * 1.25 * gl_FragColor.a, disc);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * .4, disc * gl_FragColor.a);
      }` : ''}
      gl_FragColor.rgb += far;`

const target = () => new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false })

function screen(quad: THREE.BufferGeometry, front: boolean, air: Air, { clipToWorld, eye, sun, noise }: Record<string, THREE.IUniform>) {
  const stars = !front && air.stars > 0
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, clipToWorld, eye, sun, noise, twinkle: { value: 0 } },
    depthWrite: false, depthTest: front, depthFunc: front ? THREE.GreaterDepth : THREE.AlwaysDepth,
    transparent: front, premultipliedAlpha: true,
    blending: front ? THREE.CustomBlending : THREE.NoBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
    fragmentShader: `precision highp sampler3D; varying vec2 vUv; uniform sampler2D map; uniform sampler3D noise; uniform mat4 clipToWorld; uniform vec3 eye, sun; uniform float twinkle;
      ${stars ? STARS_GLSL : ''}
      void main() { vec2 o = .6 / vec2(textureSize(map, 0));
      gl_FragColor = .25 * (texture2D(map, vUv + o) + texture2D(map, vUv - o) + texture2D(map, vUv + vec2(o.x, -o.y)) + texture2D(map, vUv + vec2(-o.x, o.y)));
      ${stars ? NIGHT(air) : ''}
      ${front ? '' : 'gl_FragColor.a = 1.0;'}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }))
  m.frustumCulled = false
  m.renderOrder = front ? 1000 : -1000
  m.name = front ? 'cloud in front' : 'cloud behind'
  return m
}
