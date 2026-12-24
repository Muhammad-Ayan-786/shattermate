import * as THREE from 'three'

const IOR = 1.5

/* What the glass needs to know about the world behind it, refreshed every frame. */
export type GlassInputs = {
  behind: { value: THREE.Texture | null }     // the scene without any glass
  walls: { value: THREE.Texture | null }      // the far inside wall of each glass piece: direction and distance
  screen: { value: THREE.Vector2 }
  toScreen: { value: THREE.Matrix4 }
}

export const glassInputs = (): GlassInputs => ({
  behind: { value: null }, walls: { value: null }, screen: { value: new THREE.Vector2(1, 1) }, toScreen: { value: new THREE.Matrix4() },
})

/* Records the inside back wall of the glass, so light can be bent a second time on its way out. */
export function wallMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vN; varying float vD;
      void main() { vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vN; varying float vD; void main() { gl_FragColor = vec4(normalize(vN), vD); }`,
  })
}

/* Cracks run along the lines where the piece will break. Freshly broken faces lie on those lines too, so they glow and then cool. */
export type Crack = {
  crackSeeds: { value: THREE.Vector3[] }      // centre of each chunk
  crackFrom: { value: THREE.Vector3 }         // where the blow landed
  crackFront: { value: number }               // how far the cracks have run
  crackHeat: { value: number }
}
export const CHUNKS = 12
export const newCrack = (): Crack => ({
  crackSeeds: { value: Array.from({ length: CHUNKS }, () => new THREE.Vector3()) },
  crackFrom: { value: new THREE.Vector3() }, crackFront: { value: -1 }, crackHeat: { value: 0 },
})
const CRACKS = `
  varying vec3 vLocal; uniform vec3 crackSeeds[${CHUNKS}], crackFrom; uniform float crackFront, crackHeat;
  vec2 crackAt(vec3 p) {                      // the bright line, and the glow round it
    int mine = 0; float near = 1e9, gap = 1e9;
    for (int i = 0; i < ${CHUNKS}; i++) { vec3 d = p - crackSeeds[i]; float l = dot(d, d); if (l < near) { near = l; mine = i; } }
    vec3 c = crackSeeds[mine];
    for (int i = 0; i < ${CHUNKS}; i++) if (i != mine) gap = min(gap, dot((crackSeeds[i] + c) * .5 - p, normalize(crackSeeds[i] - c)));
    gap = abs(gap);
    float w = fwidth(gap);
    // finer cracks wander between the main ones
    float hair = abs(sin(p.x * 29.0 + 2.6 * sin(p.y * 13.0 + p.z * 19.0)) * sin(p.z * 27.0 + 2.2 * sin(p.y * 17.0 - p.x * 15.0)));
    float fine = smoothstep(.05, .0, hair) * smoothstep(.12, .02, gap) * .45;
    float reached = smoothstep(crackFront, crackFront - .18, distance(p, crackFrom));
    float bright = max(smoothstep(.007 + w, .002, gap), fine);
    // once it has broken, the same places are whole faces: they smoulder unevenly instead of blazing
    if (crackFront > 8.0) {
      float grain = sin(p.x * 31.0 + 4.0 * sin(p.y * 11.0)) * sin(p.y * 27.0 + 3.0 * sin(p.z * 14.0)) * sin(p.z * 33.0 + 3.0 * sin(p.x * 12.0));
      bright *= .03 + .15 * smoothstep(-.35, .75, grain);
    }
    return vec2(bright, exp(-gap * gap / .0022) * (crackFront > 8.0 ? .45 : 1.0)) * reached * crackHeat;
  }`
const withLocal = (vertex: string) => vertex
  .replace('#include <common>', '#include <common>\n varying vec3 vLocal;')
  .replace('#include <project_vertex>', 'vLocal = transformed;\n #include <project_vertex>')

/* Clear glass. Light bends in at the front, crosses the piece, bends out at the back, and then
   either lands on the board, or leaves for the sky. */
export function glassMaterial(inputs: GlassInputs, { spread = false, crack = null as Crack | null } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.03, ior: IOR, specularIntensity: 1, envMapIntensity: 1.25 })
  m.defines = { ...m.defines, ...(spread ? { GLASS_SPREAD: 1 } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { behindMap: inputs.behind, wallMap: inputs.walls, screenSize: inputs.screen, toScreen: inputs.toScreen })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vWorld; varying float vUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n vUp = transformed.y; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; varying float vUp; uniform sampler2D behindMap, wallMap; uniform vec2 screenSize; uniform mat4 toScreen, projectionMatrix;`)
      .replace('void main() {', `
        #ifdef ENVMAP_TYPE_PMREM
        // where the bent light changes fast from one pixel to the next it is blurred by the same amount, so edges do not sparkle
        vec3 skyAt(vec3 dir) { return textureLod(envMap, envMapRotation * dir, roughnessToMip(clamp(.12 + length(fwidth(dir)) * .30, .12, .6))).rgb * envMapIntensity; }
        // what a ray leaving the glass at 'from' (world) sees
        vec3 seen(vec3 from, vec3 dir) {
          vec3 sky = skyAt(dir);
          bool down = dir.y < -.02;
          float far = down ? min(from.y / -dir.y, 14.0) : 7.0;
          vec3 hit = from + dir * max(far, 0.0);
          float onBoard = down ? 1.0 - smoothstep(4.6, 4.9, max(abs(hit.x), abs(hit.z))) : 0.0;
          vec4 p = toScreen * vec4(hit, 1.0);
          vec2 uv = p.xy / p.w;
          float blur = clamp(log2(length(fwidth(uv * vec2(textureSize(behindMap, 0)))) * .55 + .001), 0.0, 4.5);
          vec2 room = smoothstep(vec2(0.0), vec2(.06), uv) * smoothstep(vec2(0.0), vec2(.06), 1.0 - uv);
          float there = p.w > 0.0 ? room.x * room.y : 0.0;
          // away from the board only rays that still head into the picture can use it
          float ahead = smoothstep(-.1, .5, dot(dir, normalize(from - cameraPosition)));
          return mix(sky, textureLod(behindMap, clamp(uv, .002, .998), blur).rgb, there * mix(ahead, 1.0, onBoard));
        }
        // smoothed between pixels; dividing by the length keeps the distance right at the outline
        vec4 wallAt(vec2 uv) { vec4 w = textureLod(wallMap, uv, 0.0); float l = length(w.xyz); return l > .15 ? w / l : vec4(0.0); }
        vec3 bend(vec3 ray, vec3 wall, float ratio) { vec3 o = refract(ray, wall, ratio); return dot(o, o) < .01 ? reflect(ray, wall) : o; }
        #endif
        void main() {`)
      .replace('#include <opaque_fragment>', `
      #ifdef ENVMAP_TYPE_PMREM
      {
        vec3 I = normalize(-vViewPosition);
        float face = clamp(dot(-I, normal), 0.0, 1.0);
        float mirrorish = .04 + .96 * pow(1.0 - face, 5.0);
        vec3 inside = refract(I, normal, 1.0 / ${IOR.toFixed(2)});
        vec4 wall = wallAt(gl_FragCoord.xy / screenSize);
        float thick = clamp((wall.w - vViewPosition.z) / max(-inside.z, .35), .02, 1.0);
        // look again where the bent ray really comes out
        vec4 q = projectionMatrix * vec4(-vViewPosition + inside * thick, 1.0);
        vec4 wall2 = wallAt(q.xy / q.w * .5 + .5);
        if (wall2.w > 0.0) wall = wall2;
        vec3 out1 = wall.w > 0.0 ? -normalize(wall.xyz) : normal;     // points back into the glass
        if (dot(inside, out1) > 0.0) out1 = normalize(out1 - 1.02 * dot(inside, out1) * inside);
        vec3 leaveAt = vWorld + transformDirectionByInverseViewMatrix(inside, viewMatrix) * thick;
        leaveAt.y = max(leaveAt.y, .004);
        #ifdef GLASS_SPREAD
          vec3 light = vec3(
            seen(leaveAt, transformDirectionByInverseViewMatrix(bend(inside, out1, 1.480), viewMatrix)).r,
            seen(leaveAt, transformDirectionByInverseViewMatrix(bend(inside, out1, 1.500), viewMatrix)).g,
            seen(leaveAt, transformDirectionByInverseViewMatrix(bend(inside, out1, 1.525), viewMatrix)).b);
        #else
          vec3 light = seen(leaveAt, transformDirectionByInverseViewMatrix(bend(inside, out1, ${IOR.toFixed(2)}), viewMatrix));
        #endif
        // light that stays trapped and bounces round inside: the sparkle along every edge
        vec3 trapped = skyAt(transformDirectionByInverseViewMatrix(reflect(inside, out1), viewMatrix));
        float edge = smoothstep(.05, .75, 1.0 - face);
        light = mix(light, trapped, .10 + .34 * edge) * mix(1.0, .72, edge * (1.0 - edge) * 2.0);
        light *= exp(-thick * vec3(.10, .12, .22));                    // the faintest warmth in thick glass
        // a breath of frost low in the piece, lit by the sky, so clear pieces still read as white
        vec3 up = transformDirectionByInverseViewMatrix(normal, viewMatrix);
        float frost = (.045 + .110 * smoothstep(.42, .0, vUp)) * (.6 + .4 * up.y);
        outgoingLight = max(outgoingLight, 0.0) + (1.0 - mirrorish) * (light + frost * vec3(1.0, .965, .89));
      }
      #endif
      ${crack ? 'vec2 split = crackAt(vLocal); outgoingLight += split.x * vec3(2.5, 2.6, 2.8) + split.y * vec3(.55, .60, .70);' : ''}
      #include <opaque_fragment>`)
    if (!crack) return
    Object.assign(s.uniforms, crack)
    s.vertexShader = withLocal(s.vertexShader)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + CRACKS)
  }
  m.customProgramCacheKey = () => `glass${spread}${!!crack}`
  return m
}

export function obsidianMaterial(crack: Crack | null = null) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: 0.09, ior: 1.6, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.25 })
  if (!crack) return m
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, crack)
    s.vertexShader = withLocal(s.vertexShader)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>' + CRACKS)
      .replace('#include <opaque_fragment>', `vec2 split = crackAt(vLocal);        // fire inside the stone
        outgoingLight += split.x * vec3(5.0, 1.25, .16) + split.y * vec3(1.5, .20, .014);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'obsidian-crack'
  return m
}

/* Lighter stand-ins, only ever seen upside down in the polished board. */
export const mirrorGlass = () => new THREE.MeshStandardMaterial({ color: '#b9ae98', roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.55, envMapIntensity: 1.1 })
export const mirrorObsidian = () => new THREE.MeshStandardMaterial({ color: '#070708', roughness: 0.12, envMapIntensity: 1.1 })
