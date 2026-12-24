import { useEffect, useMemo } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { BOARD_HALF } from '../board/size'
import { SKIES } from './skies'
import type { Theme } from './themes'

const FLOOR = -3.2, BEAM = 6.4, ROW = 13, TALL = 13, THICK = 1.05
const BEAM_GLSL = `const vec3 AXIS = vec3(0.0, -1.0, 0.0);`       // a point the middle of the light passes through

/* The ruined marble hall. Every stone is made here, once, and drawn together. */
export function Hall({ theme, noise }: { theme: Theme; noise: THREE.Data3DTexture }) {
  const marble = useLoader(THREE.TextureLoader, `${import.meta.env.BASE_URL}textures/marble.webp`)
  const { group, time, dust } = useMemo(() => {
    const time = { value: 0 }, sun = { value: theme.sun }, group = new THREE.Group(), dust = motes(sun, time)
    marble.wrapS = marble.wrapT = THREE.RepeatWrapping
    group.name = 'hall'
    group.add(backdrop(sun), floor(marble, sun, theme.ember), new THREE.Mesh(ruins(), stone(marble, sun, theme.ember)), shaft(noise, sun, time), dust)
    return { group, time, dust }
  }, [theme, noise, marble])
  useEffect(() => () => group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); o.material.dispose() } }), [group])
  useFrame(({ clock, gl, camera }) => {
    time.value = clock.elapsedTime
    dust.material.uniforms.size.value = gl.domElement.height * camera.projectionMatrix.elements[5]
  })
  return <primitive object={group} />
}

/* Bright, dusty air behind everything. */
function backdrop(sun: { value: THREE.Vector3 }) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { sun },
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); }`,
    fragmentShader: `varying vec3 vP; uniform vec3 sun; ${SKIES.hall}
      void main() { gl_FragColor = vec4(skyOf(normalize(vP), sun), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }))
  m.frustumCulled = false; m.renderOrder = -1000
  return m
}

/* ---- the stones ---- */

let seed = 11
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const between = (a: number, b: number) => a + (b - a) * chance()
const bare = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n }

/* A fluted drum standing on y = 0. `broken` tears the top off unevenly. */
function drum(radius: number, height: number, broken = 0, taper = .86) {
  const g = new THREE.CylinderGeometry(radius * taper, radius, height, 80, 5).translate(0, height / 2, 0), p = g.getAttribute('position')
  const lean = chance() * 6, tilt = broken * .5
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x)
    const cut = r > radius * .5 ? 1 - .085 * Math.abs(Math.sin(a * 10)) ** .7 : 1
    const torn = broken && y > height - .01 ? tilt * (1 + Math.cos(a - lean) * r / radius) + broken * .45 * Math.abs(Math.sin(a * 3.1 + lean) * Math.sin(a * 7.3) + .4 * Math.sin(x * 9 + z * 7)) : 0
    p.setXYZ(i, x * cut, y - torn, z * cut)
  }
  const out = bare(g)
  out.computeVertexNormals()
  // smooth round the shaft, sharp at the torn top
  const smooth = g; smooth.computeVertexNormals()
  return broken ? out : bare(smooth)
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) => bare(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z))
const lathe = (points: [number, number][]) => bare(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 48))

function column(broken: number) {
  const R = THICK, base = [box(R * 2.9, .4, R * 2.9, 0, .2, 0), lathe([[R * 1.38, .4], [R * 1.42, .55], [R * 1.34, .7], [R * 1.16, .76], [R * 1.14, .86], [R * 1.24, .94], [R * 1.2, 1.06], [R * 1.0, 1.1]])]
  if (broken) return [...base, drum(R, broken - 1.1, between(.7, 1.3), 1 - .14 * broken / TALL).translate(0, 1.1, 0)]
  return [
    ...base, drum(R, TALL - 2.2).translate(0, 1.1, 0),
    lathe([[R * .86, TALL - 1.12], [R * .92, TALL - 1.06], [R * .88, TALL - 1.0], [R * 1.0, TALL - .8], [R * 1.3, TALL - .5], [R * 1.36, TALL - .42], [R * 1.3, TALL - .36]]),
    box(R * 2.9, .38, R * 2.9, 0, TALL - .19, 0),
  ]
}

/* A wall with torn upper edge and round-headed openings, facing z. */
function wall(width: number, low: number, high: number, openings: [x: number, w: number, h: number][], deep: number) {
  const s = new THREE.Shape().moveTo(-width / 2, 0)
  s.lineTo(width / 2, 0)
  for (let x = width / 2; x > -width / 2; x -= between(.5, 1.6)) { const y = between(low, high); s.lineTo(x, y); s.lineTo(x - between(.2, .6), y + between(-.4, .4)) }
  s.lineTo(-width / 2, low)
  for (const [x, w, h] of openings) {
    const o = new THREE.Path().moveTo(x - w / 2, .02)
    o.lineTo(x - w / 2, h - w / 2); o.absarc(x, h - w / 2, w / 2, Math.PI, 0, true); o.lineTo(x + w / 2, .02); o.closePath()
    s.holes.push(o)
  }
  return bare(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 20 }))
}

function ruins() {
  seed = 11
  const all: THREE.BufferGeometry[] = [], put = (parts: THREE.BufferGeometry[], x: number, y: number, z: number, turn = 0) => all.push(...parts.map((g) => g.rotateY(turn).translate(x, y, z)))
  // 0: whole, a number: broken off at that height
  const rows: [number, number[]][] = [[-ROW, [0, 0, 7.5, 3.2, 9, 0, 0, 5, 0]], [ROW, [0, 0, 0, 0, 8.4, 2.6, 0, 0, 6]]]
  for (const [x, heights] of rows) {
    all.push(box(5.4, .34, 66, x, .17, 0), box(4.4, .34, 66, x, .5, 0))
    heights.forEach((h, i) => {
      const z = (i - 4) * 6.5
      put(column(h), x, .66, z, chance() * 6)
      if (!h && heights[i + 1] === 0) all.push(box(2.3, 1.0, 6.5, x, TALL + 1.16, z + 3.25), box(2.7, .5, 6.5, x, TALL + 1.92, z + 3.25))
    })
  }
  for (const side of [-1, 1]) {
    all.push(wall(56, 15, 18.5, [[0, 9, 13], [-9.5, 4.2, 8.4], [9.5, 4.2, 8.4], [-20, 4.2, 8.4], [20, 4.2, 8.4]], 2).translate(0, 0, side * 34 - 1))
    all.push(wall(66, 5, 12, [-24, -12, 0, 12, 24].map((x) => [x, 4.6, 8] as [number, number, number]).filter((_, i) => i !== (side > 0 ? 1 : 3)), 1.6).rotateY(Math.PI / 2).translate(side * 25, 0, 0))
  }
  // fallen drums and capitals
  const lying: [number, number, number, number][] = [[-9.2, -7.4, 2.6, .5], [-6.9, -10.2, 1.7, 1.2], [9.6, -9.0, 3.0, 2.3], [9.3, 7.6, 2.2, .2], [-9.6, 8.4, 2.4, 2.0], [7.4, 11.4, 1.6, 1.0]]
  for (const [x, z, long, turn] of lying) all.push(drum(THICK * .95, long, 0, .97).translate(0, -long / 2, 0).rotateZ(Math.PI / 2).rotateY(turn).translate(x, THICK * .84, z))
  for (let i = 0; i < 130; i++) {
    const side = chance() < .5 ? -1 : 1, heap = i % 5, size = between(.10, i < 34 ? .75 : .32)
    const x = side * (ROW - between(1.5, 6.4) * (heap ? 1 : 1.2)), z = between(-24, 24)
    const g = i % 3 ? new THREE.IcosahedronGeometry(size, 0).scale(1.35, .72, 1) : new THREE.BoxGeometry(size * 2.1, size * .8, size * 1.4), p = g.getAttribute('position')
    for (let k = 0; k < p.count; k++) {
      const a = p.getX(k), b = p.getY(k), c = p.getZ(k), f = 1 + .30 * Math.sin(a * 5 / size + i) * Math.sin(c * 4 / size + b * 3 / size + i * 2)
      p.setXYZ(k, a * f, b * f * .8, c * f)
    }
    const chunk = bare(g.rotateX(between(-.5, .5)).rotateY(chance() * 6).translate(x, size * .42, z))
    chunk.computeVertexNormals()
    all.push(chunk)
  }
  const one = mergeGeometries(all), p = one.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), 0))       // nothing reaches through the floor
  for (const g of all) g.dispose()
  return one.translate(0, FLOOR, 0)
}

/* Drawn first and leaves no depth, so that the shaft of light can be measured right through it. */
function floor(marble: THREE.Texture, sun: { value: THREE.Vector3 }, ember: number) {
  const material = stone(marble, sun, ember)
  material.depthWrite = false
  const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2).translate(0, FLOOR, 0), material)
  m.renderOrder = -900
  return m
}

/* Lit without any lamps of its own: open sky above, light thrown back from the bright pool, and the beam itself. */
function stone(marble: THREE.Texture, sun: { value: THREE.Vector3 }, ember: number) {
  return new THREE.ShaderMaterial({
    uniforms: { marble: { value: marble }, sun, ember: { value: ember } },
    vertexShader: `varying vec3 vW, vN; void main() { vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; uniform sampler2D marble; uniform vec3 sun; uniform float ember;
      ${SKIES.hall} ${BEAM_GLSL}
      float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      void main() {
        vec3 n = normalize(vN), toEye = cameraPosition - vW;
        float far = length(toEye), high = vW.y - (${FLOOR.toFixed(2)});
        // stones that come too close to the camera dissolve
        if (high > .05 && far < 4.5 && smoothstep(2.0, 4.5, far) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
        vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
        float vein = texture2D(marble, vW.zy * .13).r * w.x + texture2D(marble, vW.xz * .13).r * w.y + texture2D(marble, vW.xy * .13).r * w.z;
        float worn = texture2D(marble, vW.zy * .031 + .3).r * w.x + texture2D(marble, vW.xz * .031 + .6).r * w.y + texture2D(marble, vW.xy * .031 + .1).r * w.z;
        float tone = mix(.40, .92, smoothstep(.30, .95, vein)) * mix(.55, 1.0, smoothstep(.45, .9, worn));
        if (high < .02) {                       // paving, with worn joints
          vec2 g = vW.xz / 3.4 + .5, c = floor(g), e = .5 - abs(g - c - .5);
          float wide = fwidth(vW.x) + fwidth(vW.z);
          tone *= mix(.80, 1.05, dice(c)) * mix(.30, 1.0, smoothstep(.002, .008 + wide * .25, min(e.x, e.y) + (vein - .7) * .006));
        }
        vec3 stone = tone * vec3(1.0, .95, .875);

        float shut = mix(.38, 1.0, smoothstep(0.0, 2.6, high)) * .6 + .4 * max(n.y, 0.0);        // corners near the floor stay darker
        vec3 light = mix(vec3(.022, .021, .020), vec3(.072, .069, .064), n.y * .5 + .5) * shut;
        vec3 flatSun = normalize(vec3(sun.x, 0.0, sun.z));
        light += vec3(.125, .100, .068) * pow(max(dot(n, flatSun) * .6 + .4, 0.0), 2.0) * shut;
        vec3 toPool = vec3(-.6, ${(FLOOR + .3).toFixed(2)}, -.5) - vW;
        light += vec3(1.0, .78, .50) * 1.15 * max(dot(n, normalize(toPool)) * .8 + .2, 0.0) / (1.0 + dot(toPool, toPool) * .030) * smoothstep(-.02, .8, high);

        // the beam, and the board standing in it
        float off = length(cross(vW - AXIS, sun));
        float inBeam = smoothstep(${BEAM.toFixed(1)}, ${(BEAM - 1.6).toFixed(1)}, off + (worn - .7) * 1.4);
        vec2 over = (vW + sun * ((-.45 - vW.y) / sun.y)).xz;
        vec2 q = abs(over) - ${BOARD_HALF.toFixed(2)};
        float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        inBeam *= vW.y < -.45 ? smoothstep(-.25, .35, box) : 1.0;
        light += vec3(1.0, .83, .58) * 1.75 * max(dot(n, sun), 0.0) * inBeam;

        // ember from under the board
        vec2 b = abs(vW.xz) - ${BOARD_HALF.toFixed(2)};
        float near = length(max(b, 0.0));
        light += vec3(1.0, .36, .09) * ember * .16 * exp(-near * .75) * exp(-max(high - .4, 0.0) * 1.4) * max(n.y, .15);

        vec3 c = stone * light;
        float haze = 1.0 - exp(-max(far - 17.0, 0.0) * .021);
        haze = max(haze, smoothstep(30.0, 70.0, length(vW.xz)));
        vec3 look = -toEye / far;
        c = mix(c, skyOf(normalize(vec3(look.x, max(look.y, .02), look.z)), sun), haze);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

/* The shaft of light. Only its far wall is drawn; each pixel then works out how much bright air lies in front of it. */
function shaft(noise: THREE.Data3DTexture, sun: { value: THREE.Vector3 }, time: { value: number }) {
  const long = 44
  const m = new THREE.Mesh(new THREE.CylinderGeometry(BEAM + .1, BEAM + .1, long, 48, 1, false), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { noise: { value: noise }, sun, time },
    vertexShader: `varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D; varying vec3 vP; uniform sampler3D noise; uniform vec3 sun; uniform float time; ${BEAM_GLSL}
      void main() {
        vec3 d = normalize(vP - cameraPosition), o = cameraPosition - AXIS;
        vec3 side = normalize(cross(sun, vec3(0.0, 1.0, 0.0))), up = cross(side, sun);
        vec2 p = vec2(dot(o, side), dot(o, up)), v = vec2(dot(d, side), dot(d, up));
        float a = max(dot(v, v), 1e-5), b = dot(p, v), c = dot(p, p) - ${(BEAM * BEAM).toFixed(2)}, h = b * b - a * c;
        if (h <= 0.0) discard;
        h = sqrt(h);
        float t0 = max((-b - h) / a, 0.0), t1 = min((-b + h) / a, distance(vP, cameraPosition));
        if (d.y < 0.0) t1 = min(t1, (${FLOOR.toFixed(2)} - cameraPosition.y) / d.y);
        if (t1 <= t0) discard;
        float sum = 0.0, grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        for (int i = 0; i < 6; i++) {
          vec2 at = p + v * mix(t0, t1, (float(i) + grain) / 6.0);
          float r = length(at) / ${BEAM.toFixed(1)};
          float streak = texture(noise, vec3(at * .052, time * .0035)).r;
          sum += (1.0 - r * r) * smoothstep(.30, .85, streak);
        }
        float toward = .7 + .9 * pow(max(dot(d, sun), 0.0), 2.0);
        gl_FragColor = vec4(vec3(1.0, .83, .58) * sum / 6.0 * min(t1 - t0, 14.0) * .036 * toward, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun.value)
  m.position.copy(sun.value).multiplyScalar(long / 2 - 4).add(new THREE.Vector3(0, -1, 0))
  m.frustumCulled = false; m.renderOrder = 890
  return m
}

/* Dust turning over in the light. */
function motes(sun: { value: THREE.Vector3 }, time: { value: number }, count = 520) {
  seed = 5
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) { const r = Math.sqrt(chance()) * BEAM * .95, a = chance() * Math.PI * 2; seeds.set([Math.cos(a) * r, Math.sin(a) * r, chance(), chance()], i * 4) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { sun, time, size: { value: 1 } },
    vertexShader: `attribute vec4 seed; uniform vec3 sun; uniform float time, size; varying float a; ${BEAM_GLSL}
      void main() {
        vec3 side = normalize(cross(sun, vec3(0.0, 1.0, 0.0))), up = cross(side, sun);
        float k = fract(seed.z - time * (.0025 + seed.w * .004));
        vec2 at = seed.xy + .5 * vec2(sin(time * .13 + seed.w * 40.0), cos(time * .11 + seed.z * 40.0));
        vec3 p = AXIS + side * at.x + up * at.y + sun * (k * 17.0 - 2.0);
        a = smoothstep(0.0, .1, k) * smoothstep(1.0, .8, k) * (.35 + .65 * pow(.5 + .5 * sin(time * (.4 + seed.w) + seed.z * 60.0), 2.0)) * smoothstep(1.0, .8, length(at) / ${BEAM.toFixed(1)});
        vec4 mv = viewMatrix * vec4(p, 1.0);
        a *= smoothstep(1.0, 3.0, -mv.z);
        gl_Position = projectionMatrix * mv; gl_PointSize = max(size * (.010 + seed.w * seed.w * .020) / -mv.z, 1.2); }`,
    fragmentShader: `varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.0;
      gl_FragColor = vec4(vec3(1.0, .85, .60) * a * exp(-d * d * 3.5) * .8, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }))
  p.frustumCulled = false; p.renderOrder = 1001
  return p
}
