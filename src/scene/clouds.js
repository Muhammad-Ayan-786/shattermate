import * as THREE from 'three'
import { SKY_GLSL, SUN } from './sky.js'
import { BOARD_DEPTH } from './board.js'

const FRAG = /* glsl */ `
  precision highp float; precision highp sampler3D;
  layout(location = 0) out vec4 oBack;    // sky and cloud with no board in the way
  layout(location = 1) out vec4 oFront;   // only the cloud between the camera and the board
  in vec2 vUv;
  uniform sampler3D noise; uniform sampler2D prevBack, prevFront;
  uniform mat4 clipToWorld; uniform vec3 eye, sun; uniform float time, seed, keep; uniform vec2 res;
  ${SKY_GLSL}

  float boxDist(vec2 p) { vec2 q = abs(p) - 4.0; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }

  // height of the cloud above p.y (positive = inside)
  float cloud(vec3 p, bool fine) {
    float r = length(p.xz), far = smoothstep(9.0, 46.0, r);
    vec3 w = p + vec3(time * .05, 0.0, time * .03);
    float roll = textureLod(noise, vec3(w.x, 3.7, w.z) * .021, 0.0).r;
    float tall = textureLod(noise, vec3(w.x + 31.0, 9.0, w.z) * .0085, 0.0).r;
    float top = -1.55 + roll * 2.0 + far * (max(tall - .42, 0.0) * 17.0 - .6);
    float d = boxDist(p.xz);
    top = mix(min(top, -.30 + max(d, 0.0) * .20), top, smoothstep(1.0, 6.0, d));
    top = mix(top, -.30, smoothstep(2.2, .1, d) * .66);   // cloud laps against the sides of the board
    float s = top - p.y;
    if (s < -1.6 - far * 3.0) return -1.0;
    float puff = textureLod(noise, w * vec3(.082, .098, .082), 0.0).r;
    s += (puff - .56) * mix(1.75, 4.6, far);
    if (fine) s -= (1.0 - textureLod(noise, w * mix(.37, .27, far) + vec3(0.0, time * .006, 0.0), 0.0).g) * mix(.66, .95, far);
    if (d < .25) s = min(s, (-.10 - p.y) * 2.0);
    return s;
  }

  void main() {
    vec4 h = clipToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 dir = normalize(h.xyz / h.w - eye);

    // where the ray meets the board; rays that miss split at their closest point instead
    vec3 lo = (vec3(-4.0, -${BOARD_DEPTH.toFixed(2)}, -4.0) - eye) / dir, hi = (vec3(4.0, 0.0, 4.0) - eye) / dir;
    vec3 a = min(lo, hi), b = max(lo, hi);
    float tIn = max(max(a.x, a.y), a.z), tOut = min(min(b.x, b.y), b.z);
    // a ray that only just misses uses a slightly larger box, so the board's outline stays clean
    vec3 lo2 = (vec3(-4.4, -${(BOARD_DEPTH + 0.4).toFixed(2)}, -4.4) - eye) / dir, hi2 = (vec3(4.4, 0.4, 4.4) - eye) / dir;
    vec3 a2 = min(lo2, hi2), b2 = max(lo2, hi2);
    float in2 = max(max(a2.x, a2.y), a2.z), out2 = min(min(b2.x, b2.y), b2.z);
    float split = tIn < tOut && tOut > 0.0 ? tIn : in2 < out2 && out2 > 0.0 ? in2 + .4 : max(dot(-eye, dir), 0.0);

    vec3 sky = duskSky(dir, sun);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + seed * .61803399);
    float t = eye.y > 7.0 && dir.y < 0.0 ? (7.0 - eye.y) / dir.y : 0.4;
    t += grain * max(.16, t * .045);
    vec3 col = vec3(0.0); float T = 1.0; vec4 front = vec4(0.0); bool passed = false;
    float cosSun = dot(dir, sun);
    float rimLight = .10 + 1.15 * pow(max(cosSun, 0.0), 6.0);

    for (int i = 0; i < 72; i++) {
      vec3 p = eye + dir * t;
      if (!passed && t > split) { front = vec4(col, 1.0 - T); passed = true; }
      if (T < .02 || t > 150.0 || (dir.y > 0.0 && p.y > 8.5)) break;
      float s = cloud(p, true);
      float dt = max(.15, t * .042);
      if (s > 0.0) {
        float far = smoothstep(9.0, 46.0, length(p.xz));
        float dens = min(s * 2.2, 1.7) / (1.0 + far * 1.4);
        float reach = mix(.55, 2.2, far);
        float s1 = max(cloud(p + sun * reach, false), 0.0), s2 = max(cloud(p + sun * reach * 2.6, false), 0.0);
        float lit = exp(-(s1 * 1.5 + s2 * .75) / (1.0 + far * 1.6));
        float open = exp(-s * mix(.85, .38, far));
        vec3 c = vec3(.036, .086, .120) * (.09 + .91 * open * open) + vec3(.092, .160, .195) * lit * .58 + vec3(1.0, .60, .30) * lit * rimLight * .24;
        // ember glow: strongest in the cloud pressed against the lower edge of the board
        float d = boxDist(p.xz);
        if (d < 5.0) {
          vec2 e = abs(p.x) > abs(p.z) ? vec2(p.z, 0.0) : vec2(p.x, 0.0);
          float beat = .45 + .55 * pow(.5 + .5 * sin(e.x * 3.1416 + (abs(p.x) > abs(p.z) ? 1.2 : 0.0)), 2.0);
          float near = exp(-abs(d) * 2.7) * exp(-pow((p.y + .78) / .62, 2.0));
          float wide = exp(-max(d, 0.0) * .62) * exp(-pow((p.y + 1.0) / 1.1, 2.0));
          c += vec3(1.0, .34, .070) * near * beat * 1.25 + vec3(.80, .26, .070) * wide * .05;
        }
        // distance melts into the horizon
        float haze = 1.0 - exp(-max(t - 20.0, 0.0) * .0095);
        c = mix(c, duskSky(normalize(vec3(dir.x, .035, dir.z)), sun) * .42, haze);
        float k = 1.0 - exp(-dens * dt * 2.6);
        col += c * k * T; T *= 1.0 - k;
      } else if (s < -.6) dt *= 1.5;
      t += dt;
    }
    if (!passed) front = vec4(col, 1.0 - T);
    if (dir.y < 0.0) sky = mix(sky, duskSky(normalize(vec3(dir.x, .035, dir.z)), sun) * .46, smoothstep(0.0, -.05, dir.y));
    vec4 back = vec4(col + sky * T, 1.0);
    oBack = mix(back, textureLod(prevBack, vUv, 0.0), keep);
    oFront = mix(front, textureLod(prevFront, vUv, 0.0), keep);
  }
`

/* The sea of cloud. It is marched at low resolution and builds up over a few frames. */
export async function buildClouds(url = `${import.meta.env.BASE_URL}textures/cloud-noise.bin`) {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer())
  const n = Math.round(Math.cbrt(bytes.length / 2))
  const noise = new THREE.Data3DTexture(bytes, n, n, n)
  noise.format = THREE.RGFormat
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping
  noise.minFilter = noise.magFilter = THREE.LinearFilter
  noise.unpackAlignment = 1
  noise.needsUpdate = true

  const make = () => new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false })
  let read = make(), write = make()
  const quad = new THREE.PlaneGeometry(2, 2)
  const pass = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: {
      noise: { value: noise }, prevBack: { value: null }, prevFront: { value: null }, clipToWorld: { value: new THREE.Matrix4() },
      eye: { value: new THREE.Vector3() }, sun: { value: SUN }, time: { value: 0 }, seed: { value: 0 }, keep: { value: 0 }, res: { value: new THREE.Vector2() },
    },
    vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: FRAG,
  })
  const passScene = new THREE.Scene()
  const passMesh = new THREE.Mesh(quad, pass)
  passMesh.frustumCulled = false
  passScene.add(passMesh)
  const passCam = new THREE.Camera()

  const screen = (front) => {
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: { map: { value: null } },
      depthWrite: false, depthTest: front, depthFunc: front ? THREE.GreaterDepth : THREE.AlwaysDepth,
      transparent: front, premultipliedAlpha: true,
      blending: front ? THREE.CustomBlending : THREE.NoBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D map;
        void main() { vec2 o = .6 / vec2(textureSize(map, 0));
        gl_FragColor = .25 * (texture2D(map, vUv + o) + texture2D(map, vUv - o) + texture2D(map, vUv + vec2(o.x, -o.y)) + texture2D(map, vUv + vec2(-o.x, o.y)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }))
    m.frustumCulled = false
    m.renderOrder = front ? 1000 : -1000
    m.name = front ? 'cloud in front' : 'cloud behind'
    return m
  }
  const back = screen(false), front = screen(true)
  const last = new THREE.Matrix4()
  let fresh = true, frame = 0, tick = 0, settled = 0

  return {
    back, front,
    resize(w, h) { for (const t of [read, write]) t.setSize(Math.max(8, Math.round(w)), Math.max(8, Math.round(h))); fresh = true },
    render(renderer, camera, time) {
      tick++
      const u = pass.uniforms
      camera.updateMatrixWorld()
      u.clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
      const moved = !last.equals(u.clipToWorld.value)
      if (!moved && !fresh && settled > 14 && tick % 3) return   // the camera is at rest: cloud drifts slowly enough to skip
      settled = moved ? 0 : settled + 1
      last.copy(u.clipToWorld.value)
      u.eye.value.setFromMatrixPosition(camera.matrixWorld)
      u.time.value = time
      u.seed.value = frame++ % 64
      u.keep.value = fresh ? 0 : moved ? 0.55 : settled > 14 ? 0.86 : 0.9
      fresh = false
      u.prevBack.value = read.textures[0]
      u.prevFront.value = read.textures[1]
      renderer.setRenderTarget(write)
      renderer.render(passScene, passCam)
      renderer.setRenderTarget(null)
      back.material.uniforms.map.value = write.textures[0]
      front.material.uniforms.map.value = write.textures[1]
      ;[read, write] = [write, read]
    },
  }
}
