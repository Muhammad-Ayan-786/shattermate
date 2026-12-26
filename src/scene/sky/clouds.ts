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
  layout(location = 2) out vec4 oFar;     // how far away what was seen is: all of it, and only the cloud in front
  uniform sampler3D noise;
  uniform mat4 clipToWorld; uniform vec3 eye, sun; uniform vec2 size, spot; uniform float time, seed;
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
    s += (puff - .55) * mix(2.3, ${air.gaps ? '4.8' : '6.6'}, far);
    if (fine) s -= (1.0 - textureLod(noise, w * mix(.37, .27, far) + vec3(0.0, time * .006, 0.0), 0.0).g) * mix(.52, 1.1, far);
    if (d < .25) s = min(s, (-.10 - p.y) * 2.0);
    ${air.gaps ? 's = min(s, p.y + 4.4 + far * 20.0);' : ''}
    return s;
  }

  void main() {
    // one of the four dots of the finished picture that this one stands for; the others get their turn in the next frames
    vec2 at = (floor(gl_FragCoord.xy) * 2.0 + spot + .5) / size;
    vec4 h = clipToWorld * vec4(at * 2.0 - 1.0, 1.0, 1.0);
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
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) * 2.0 + spot, vec2(.06711056, .00583715))) + seed * .61803399);
    float t = eye.y > 7.0 && dir.y < 0.0 ? (7.0 - eye.y) / dir.y : 0.4;
    t += grain * max(.16, t * .045);
    vec3 col = vec3(0.0); float T = 1.0, sum = 0.0, sumFront = 0.0; vec4 front = vec4(0.0); bool passed = false;
    float cosSun = dot(dir, sun);
    float rimLight = .10 + 1.15 * pow(max(cosSun, 0.0), 6.0);

    for (int i = 0; i < 72; i++) {
      vec3 p = eye + dir * t;
      if (!passed && t > split) { front = vec4(col, 1.0 - T); sumFront = sum; passed = true; }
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
        col += c * k * T; sum += t * k * T; T *= 1.0 - k;
      } else if (s < -.6) dt *= 1.5;
      t += dt;
    }
    if (!passed) { front = vec4(col, 1.0 - T); sumFront = sum; }
    if (dir.y < 0.0) sky = mix(sky, skyOf(normalize(vec3(dir.x, .035, dir.z)), sun) * .46, smoothstep(0.0, -.05, dir.y));
    ${air.gaps ? 'sky = mix(sky, vec3(.0022, .0062, .0105), smoothstep(-.06, -.30, dir.y));' : ''}
    ${air.aurora ? 'if (T > .02) sky += auroraOf(dir, time, grain);' : ''}
    vec4 back = vec4(col + sky * T, T);
    oBack = back;
    oFront = front;
    oFar = vec4(sum + T * 150.0, front.a > .01 ? sumFront / front.a : min(split, 60.0), 0.0, 0.0);
  }
`

/* A soft but not blurred look between the dots of a picture. */
const SHARP = /* glsl */ `
  vec4 sharp(sampler2D map, vec2 uv) {
    vec2 size = vec2(textureSize(map, 0)), p = uv * size, c = floor(p - .5) + .5, f = p - c;
    vec2 w0 = f * (-.5 + f * (1.0 - .5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w3 = f * f * (-.5 + .5 * f), w2 = 1.0 - w0 - w1 - w3, w12 = w1 + w2;
    vec2 a = (c - 1.0) / size, b = (c + w2 / w12) / size, d = (c + 2.0) / size;
    vec4 m = textureLod(map, b, 0.0);
    vec4 sum = textureLod(map, vec2(b.x, a.y), 0.0) * (w12.x * w0.y) + textureLod(map, vec2(a.x, b.y), 0.0) * (w0.x * w12.y) + m * (w12.x * w12.y)
      + textureLod(map, vec2(d.x, b.y), 0.0) * (w3.x * w12.y) + textureLod(map, vec2(b.x, d.y), 0.0) * (w12.x * w3.y);
    return max(sum / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
  }`

/* Puts the new dots into the picture built up so far, which first moves along with the camera. So it stays clean while the camera flies. */
const gather = /* glsl */ `
  precision highp float;
  layout(location = 0) out vec4 oBack;
  layout(location = 1) out vec4 oFront;
  uniform sampler2D newBack, newFront, newFar, oldBack, oldFront;
  uniform mat4 clipToWorld, worldToOld; uniform vec3 eye; uniform vec2 size, spot; uniform float fresh, own, others; uniform bool moved;
  ${SHARP}
  vec2 before(vec3 dir, float far) { vec4 p = worldToOld * vec4(eye + dir * far, 1.0); return p.w > 0.0 ? p.xy / p.w * .5 + .5 : vec2(-1.0); }
  vec4 blend(sampler2D now, sampler2D old, vec2 low, vec2 was, bool mine) {
    vec4 soft = textureLod(now, low, 0.0), next = mine ? texelFetch(now, ivec2(gl_FragCoord.xy) / 2, 0) : soft;
    if (any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)))) return soft;
    vec4 kept = moved ? sharp(old, was) : texelFetch(old, ivec2(gl_FragCoord.xy), 0);
    if (moved) {              // what the camera has uncovered must not show what stood there before
      vec2 o = 1.5 / vec2(textureSize(now, 0));
      vec4 a = textureLod(now, low + vec2(o.x, 0.0), 0.0), b = textureLod(now, low - vec2(o.x, 0.0), 0.0), c = textureLod(now, low + vec2(0.0, o.y), 0.0), d = textureLod(now, low - vec2(0.0, o.y), 0.0);
      vec4 least = min(min(min(a, b), min(c, d)), soft), most = max(max(max(a, b), max(c, d)), soft), room = (most - least) * 1.1 + .006;
      kept = clamp(kept, least - room, most + room);
    }
    return mix(kept, next, max(mine ? own : others, fresh));
  }
  void main() {
    vec2 uv = gl_FragCoord.xy / size, low = ((gl_FragCoord.xy - spot - .5) * .5 + .5) / (size * .5);
    vec4 h = clipToWorld * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 dir = normalize(h.xyz / h.w - eye);
    vec2 far = textureLod(newFar, low, 0.0).xy;
    ivec2 one = ivec2(gl_FragCoord.xy) % 2; bool mine = one == ivec2(spot);
    oBack = blend(newBack, oldBack, low, moved ? before(dir, far.x) : uv, mine);
    oFront = blend(newFront, oldFront, low, moved ? before(dir, far.y) : uv, mine);
  }`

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

/* The sea of cloud. A quarter of its dots are worked out in each frame, and the picture builds up from them. */
export class Clouds {
  readonly back: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  readonly front: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private read = target(2)
  private write = target(2)
  private dots = target(3)
  private pass: THREE.ShaderMaterial
  private joining: THREE.ShaderMaterial
  private mesh: THREE.Mesh
  private scene = new THREE.Scene()
  private flat = new THREE.Camera()
  private last = new THREE.Matrix4()
  private stood = new THREE.Vector3()
  private built = 0          // frames since the picture was begun
  private frame = 0
  private tick = 0
  private settled = 0

  constructor(noise: THREE.Data3DTexture, theme: Theme, air: Air) {
    const quad = new THREE.PlaneGeometry(2, 2), same = { glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }` }
    const view = { clipToWorld: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, size: { value: new THREE.Vector2() }, spot: { value: new THREE.Vector2() } }
    this.pass = new THREE.ShaderMaterial({
      ...same, uniforms: { ...view, noise: { value: noise }, sun: { value: theme.sun }, time: { value: 0 }, seed: { value: 0 } },
      fragmentShader: march(theme, air),
    })
    const [back, front, far] = this.dots.textures
    this.joining = new THREE.ShaderMaterial({
      ...same, fragmentShader: gather,
      uniforms: { ...view, newBack: { value: back }, newFront: { value: front }, newFar: { value: far }, oldBack: { value: null }, oldFront: { value: null }, worldToOld: { value: new THREE.Matrix4() }, fresh: { value: 1 }, own: { value: 1 }, others: { value: 0 }, moved: { value: false } },
    })
    this.mesh = new THREE.Mesh(quad, this.pass)
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    this.back = screen(quad, false, air, this.pass.uniforms)
    this.front = screen(quad, true, air, this.pass.uniforms)
  }

  /* w, h: the size at which cloud is worked out. The finished picture is twice as fine. */
  resize(w: number, h: number) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h))
    if (this.dots.width === w && this.dots.height === h) return
    this.dots.setSize(w, h); this.read.setSize(w * 2, h * 2); this.write.setSize(w * 2, h * 2)
    this.built = 0
  }

  prepare(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(this.dots); this.mesh.material = this.pass; renderer.compile(this.scene, this.flat)
    renderer.setRenderTarget(this.write); this.mesh.material = this.joining; renderer.compile(this.scene, this.flat)
  }

  render(renderer: THREE.WebGLRenderer, camera: THREE.Camera, time: number) {
    this.tick++
    const u = this.pass.uniforms, j = this.joining.uniforms
    const view = u.clipToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    const moved = !this.last.equals(view)
    this.back.material.uniforms.twinkle.value = calm() ? 0 : time
    if (!moved && this.settled > 40 && this.tick % 3) return   // at rest: cloud drifts slowly enough to skip
    this.settled = moved ? 0 : this.settled + 1
    this.last.copy(view)
    u.eye.value.setFromMatrixPosition(camera.matrixWorld)
    if (this.stood.distanceTo(u.eye.value) > 2) this.built = 0         // the camera jumped: begin a new picture instead of clearing the old one dot by dot
    this.stood.copy(u.eye.value)
    u.time.value = time
    const turn = this.frame++
    u.seed.value = Math.floor(turn / 4) % 256 + (turn % 4) * .37       // every dot sees a well spread row of values over its own turns
    u.spot.value.set(...SPOTS[turn % 4])
    u.size.value.set(this.write.width, this.write.height)
    j.moved.value = moved
    j.fresh.value = this.built < 1 ? 1 : this.built < 40 ? 1 / (1 + this.built * .4) * (this.built < 8 ? 1 : .5) : 0
    j.own.value = moved ? .08 : this.settled > 24 ? .055 : .10; j.others.value = moved ? .012 : 0
    this.built++
    j.oldBack.value = this.read.textures[0]; j.oldFront.value = this.read.textures[1]
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.dots); this.mesh.material = this.pass
    renderer.render(this.scene, this.flat)
    renderer.setRenderTarget(this.write); this.mesh.material = this.joining
    renderer.render(this.scene, this.flat)
    renderer.setRenderTarget(before)
    j.worldToOld.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)      // for the next frame
    this.back.material.uniforms.worldToClip.value.copy(j.worldToOld.value)
    this.back.material.uniforms.map.value = this.write.textures[0]
    this.front.material.uniforms.map.value = this.write.textures[1]
    const swap = this.read; this.read = this.write; this.write = swap
  }

  dispose() { for (const it of [this.read, this.write, this.dots, this.pass, this.joining, this.back.material, this.front.material, this.back.geometry]) it.dispose() }
}
const SPOTS: [number, number][] = [[0, 0], [1, 1], [1, 0], [0, 1]]

/* What stands in the sky, drawn at full sharpness and seen only where the cloud lets it through: stars, the sun, the moon. */
const DISC = .036, MOON = .046          // half as wide as they look, in radians
const STARS = (air: Air) => /* glsl */ `
      vec3 far = starsAt(d, twinkle, ${air.stars.toFixed(2)}) * smoothstep(.0, .09, abs(d.y)) * smoothstep(.55, 1.0, open);
      ${air.moon ? `
      float m = length(d - sun) / ${MOON};
      gl_FragColor.rgb += vec3(.60, .72, .82) * (exp(-max(m - 1.0, 0.0) * 1.5) * .060 + exp(-max(m - 1.0, 0.0) * .34) * .034) * (.25 + .75 * open);
      if (m < 1.02) {
        vec3 side = normalize(cross(sun, vec3(0.0, 1.0, 0.0))), up = cross(side, sun);
        vec2 q = vec2(dot(d, side), dot(d, up)) / ${MOON};
        q = mat2(.956, .292, -.292, .956) * q;                       // it leans, as it does when it climbs
        vec3 face = texture2D(moon, q * .5 + .5).rgb;
        float disc = smoothstep(1.0, 1.0 - fwidth(m) * 1.5, m);
        far = mix(far, vec3(1.0, .97, .92) * (face * face * 2.3 + .003) * open, disc);
      }` : ''}
      gl_FragColor.rgb += far;`
const SUN = /* glsl */ `
      float c = dot(d, sun);
      if (c > .55) {
        float a = acos(min(c, 1.0));
        vec4 there = worldToClip * vec4(eye + sun * 100.0, 1.0);
        vec2 way = (there.xy / there.w * .5 + .5 - vUv) / 14.0;
        // light and shadow streaming past the edges of the cloud: how open the sky is on the way to the sun
        float rays = 0.0, fade = 1.0, all = 0.0, start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        for (int i = 0; i < 14; i++) { rays += textureLod(map, vUv + way * (float(i) + start), 0.0).a * fade; all += fade; fade *= .90; }
        rays /= all;
        float near = exp(-a * 7.5), wide = exp(-a * 3.0);
        vec3 warm = vec3(1.0, .47, .15);
        gl_FragColor.rgb += warm * rays * (near * .26 + wide * .13) * (.30 + .70 * open + .25 * (1.0 - open) * near);
        // the disc, as a low sun really looks: flattened a little and lightly rippled by the air it shines through,
        // pale gold above and amber below, darker towards its rim, with thin veils of high cloud drifting across it
        vec3 side = normalize(cross(sun, vec3(0.0, 1.0, 0.0))), up = cross(side, sun);
        vec2 q = vec2(dot(d, side), dot(d, up)) / ${DISC};
        q.y *= 1.05;
        float r = length(q), high = smoothstep(-1.1, .7, q.y);
        r += (1.0 - high) * .0045 * sin(q.y * 31.0 + twinkle * .6) * smoothstep(.6, 1.0, r);
        float mu = sqrt(max(1.0 - r * r, 0.0)), disc = smoothstep(1.0 + fwidth(r), .93, r), air = max(r - 1.0, 0.0);
        // streaks: long and thin, darkest where they lie across the light
        float slope = q.y + q.x * .05;
        float a1 = textureLod(noise, vec3(q.x * .018 + twinkle * .0010, slope * .110, .37), 0.0).r;
        float a2 = textureLod(noise, vec3(q.x * .050 + twinkle * .0017, slope * .330 + a1 * .20, .81), 0.0).r;
        float band = exp(-pow((slope + .50 + (a1 - .5) * .9) / .17, 2.0)) * smoothstep(3.6, .4, abs(q.x + .5));      // one always lies across the lower half
        float veil = min(smoothstep(.46, .72, a1 * .55 + a2 * .52) * smoothstep(1.2, -.3, q.y) + band * (.35 + .75 * a2), 1.0);
        vec3 fire = mix(vec3(1.0, .40, .075), vec3(1.0, .70, .30), high * (.45 + .55 * mu)) * mix(2.6, 5.2, high) * (.42 + .58 * mu);
        vec3 halo = vec3(1.0, .43, .095) * (exp(-air * 2.2) * .85 + exp(-air * .62) * .42) + vec3(1.0, .48, .15) * exp(-air * .20) * .10;
        vec3 seen = mix(gl_FragColor.rgb + halo, fire, disc);
        vec3 streak = vec3(.50, .215, .095) + vec3(.62, .22, .05) * exp(-air * .8);
        seen = mix(seen, streak, veil * .80 * exp(-air * .26));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, seen, open);
      }`

/* The moon's face, painted by tools/build_moon.py. Fetched the first time it is needed. */
let face: THREE.Texture | null = null
const moonFace = () => {
  if (!face) { face = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/moon.webp`); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 4 }
  return face
}

const target = (count: number) => new THREE.WebGLRenderTarget(4, 4, { count, type: THREE.HalfFloatType, depthBuffer: false })

function screen(quad: THREE.BufferGeometry, front: boolean, air: Air, { clipToWorld, eye, sun, noise }: Record<string, THREE.IUniform>) {
  const stars = !front && air.stars > 0, sunny = !front && air.sun, moon = !front && air.moon
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, clipToWorld, eye, sun, noise, moon: { value: moon ? moonFace() : null }, worldToClip: { value: new THREE.Matrix4() }, twinkle: { value: 0 } },
    depthWrite: false, depthTest: front, depthFunc: front ? THREE.GreaterDepth : THREE.AlwaysDepth,
    transparent: front, premultipliedAlpha: true,
    blending: front ? THREE.CustomBlending : THREE.NoBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D map, moon; uniform sampler3D noise; uniform mat4 clipToWorld, worldToClip; uniform vec3 eye, sun; uniform float twinkle;
      ${stars ? STARS_GLSL : ''}
      void main() { vec2 o = .7 / vec2(textureSize(map, 0));
      gl_FragColor = .25 * (texture2D(map, vUv + o) + texture2D(map, vUv - o) + texture2D(map, vUv + vec2(o.x, -o.y)) + texture2D(map, vUv + vec2(-o.x, o.y)));
      ${stars || sunny ? `
      float open = gl_FragColor.a;
      vec4 h = clipToWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
      vec3 d = normalize(h.xyz / h.w - eye);` : ''}
      ${stars ? STARS(air) : ''}
      ${sunny ? SUN : ''}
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
