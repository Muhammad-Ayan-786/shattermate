import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const BOARD_DEPTH = 0.86

/* One square is a solid block with a fine polished bevel, as in the first reference:
   the checker pattern runs down the sides and there is no frame. */
function block() {
  const half = 0.4985, b = 0.014, y0 = -BOARD_DEPTH
  const shape = new THREE.Shape()
  shape.moveTo(-half + b, -half + b)
  shape.lineTo(half - b, -half + b)
  shape.lineTo(half - b, half - b)
  shape.lineTo(-half + b, half - b)
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: -y0 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 1,
  })
  g.rotateX(-Math.PI / 2)
  g.translate(0, y0 + b, 0)
  g.deleteAttribute('uv')
  return g
}

export function buildBoard(mirror) {
  const base = block()
  const parts = []
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const g = base.clone().translate(file - 3.5, 0, 3.5 - rank)
      const light = (file + rank) % 2            // a1 is dark
      const n = g.attributes.position.count
      const tile = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) tile.set([light, file - 3.5, 3.5 - rank], i * 3)
      g.setAttribute('tile', new THREE.BufferAttribute(tile, 3))
      parts.push(g)
    }
  }
  const material = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.1, envMapIntensity: 0.62 })
  material.onBeforeCompile = (s) => {
    s.uniforms.mirrorMap = { value: mirror.texture }
    s.uniforms.mirrorMatrix = { value: mirror.matrix }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 tile; varying vec3 vTile; varying vec3 vWorld; varying vec3 vFace; varying vec4 vMirror; uniform mat4 mirrorMatrix;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vTile = tile; vFace = normal; vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = mirrorMatrix * vec4(vWorld, 1.0);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTile; varying vec3 vWorld; varying vec3 vFace; varying vec4 vMirror; uniform sampler2D mirrorMap;
        float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float fb(vec3 p) { return n3(p) * .53 + n3(p * 2.1 + 7.0) * .29 + n3(p * 4.3 + 3.0) * .18; }
        float veinAt(vec3 p, float w) { float a = fb(p + fb(p * 1.7) * 1.6); return smoothstep(w, 0.0, abs(a - .5)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // every block is cut from its own piece of stone
        vec3 stone = vWorld + vec3(h3(vTile + 1.0), h3(vTile + 5.0), h3(vTile + 9.0)) * 37.0;
        float isLight = vTile.x;
        float veins = veinAt(stone * 1.5, .030) * .65 + veinAt(stone * 3.6 + 11.0, .022) * .35;
        float cloudy = fb(stone * 2.2);
        vec3 ivory = mix(vec3(.74, .715, .650), vec3(.62, .595, .535), cloudy * .55) * (1.0 - veins * .30);
        vec3 obsidian = vec3(.0052, .0056, .0062) + vec3(.060, .062, .060) * veins * (.35 + cloudy * .5);
        diffuseColor.rgb = mix(obsidian, ivory, isLight);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.055, .13, isLight) + cloudy * .03;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // ember light held in the cloud, soaking up the sides of the stone
        float side = 1.0 - smoothstep(.3, .8, abs(vFace.y));
        vec2 onFace = abs(vFace.x) > abs(vFace.z) ? vec2(vWorld.z - vTile.z, vWorld.y) : vec2(vWorld.x - vTile.y, vWorld.y);
        float seed = h3(vTile * 3.1 + 2.0);
        float spot = exp(-pow((onFace.x + (seed - .5) * .36) / .24, 2.0) - pow((onFace.y + ${(BOARD_DEPTH - 0.16).toFixed(2)}) / .15, 2.0));
        float soak = exp(-(onFace.y + ${BOARD_DEPTH.toFixed(2)}) / .24);
        float flick = .55 + .45 * seed;
        totalEmissiveRadiance += side * mix(.05, 1.0, isLight) * flick * (vec3(.88, .27, .055) * soak * .85 + vec3(1.0, .52, .17) * spot * 2.4);`)
      .replace('#include <opaque_fragment>', `
        // polished top: the pieces standing on it, seen upside down
        float top = smoothstep(.9, .999, vFace.y);
        float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float fres = .045 + .955 * pow(1.0 - facing, 5.0);
        vec2 muv = vMirror.xy / vMirror.w + (vec2(n3(stone * 9.0), n3(stone * 9.0 + 4.0)) - .5) * .0016;
        vec4 mir = texture2D(mirrorMap, muv) * top;
        outgoingLight -= reflectedLight.directSpecular * .82;   // keep the low sun a sheen, not a flare
        outgoingLight -= reflectedLight.indirectSpecular * mir.a;
        outgoingLight = max(outgoingLight, 0.0) + mir.rgb * (fres * 1.6 + .035);
        #include <opaque_fragment>`)
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), material)
  mesh.receiveShadow = true
  mesh.name = 'board'
  return mesh
}
