import * as THREE from 'three'
import type { Mirror } from './mirror'
import { BOARD_DEPTH } from './size'

/* The 64 squares: frosted white marble and polished black stone with a hairline of gold between them. */
export function stoneMaterial(marble: THREE.Texture, black: THREE.Texture, mirror: Mirror) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.2, envMapIntensity: 0.7 })
  m.onBeforeCompile = (s) => {
    s.uniforms.marbleMap = { value: marble }
    s.uniforms.blackMap = { value: black }
    s.uniforms.mirrorMap = { value: mirror.target.texture }
    s.uniforms.mirrorMatrix = { value: mirror.matrix }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; varying vec4 vMirror; uniform mat4 mirrorMatrix;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vMirror = mirrorMatrix * vec4(vWorld, 1.0);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; varying vec4 vMirror; uniform sampler2D marbleMap, blackMap, mirrorMap;
        float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 at = vWorld.xz + 4.0, cell = clamp(floor(at), 0.0, 7.0), in1 = at - cell - .5;
        float isLight = mod(cell.x + cell.y, 2.0) < .5 ? 1.0 : 0.0;           // a1 is dark
        // every square is cut from its own piece of stone
        float quarter = floor(dice(cell + 3.0) * 4.0) * 1.5707963;
        mat2 turn = mat2(cos(quarter), -sin(quarter), sin(quarter), cos(quarter));
        vec2 cut = turn * in1 * .34 + vec2(dice(cell), dice(cell + 7.0));
        vec2 dx = dFdx(at) * .34, dy = dFdy(at) * .34;
        float white = textureGrad(marbleMap, cut, dx, dy).r, dark = textureGrad(blackMap, cut, dx, dy).r;
        vec2 edge = .5 - abs(in1);
        float rim = min(edge.x, edge.y), wide = max(fwidth(at.x), fwidth(at.y)) * .75;
        bool outer = at.x < .02 || at.y < .02 || at.x > 7.98 || at.y > 7.98;
        float line = outer ? 0.0 : (1.0 - smoothstep(.0065 - wide * .5, .0065 + wide, rim)) * min(1.0, .013 / max(wide, .001) + .25);
        float shade = 1.0 - .22 * exp(-rim / .02);
        diffuseColor.rgb = mix(vec3(.004, .0042, .0046) + vec3(.42, .41, .385) * pow(dark, 1.6), mix(.62, 1.0, smoothstep(.35, .95, white)) * vec3(1.0, .975, .915), isLight) * shade;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .40, .16), line);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(.07, .46, isLight), .28, line);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = line;`)
      .replace('#include <opaque_fragment>', `
        float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float fres = .045 + .955 * pow(1.0 - facing, 5.0);
        vec2 muv = vMirror.xy / vMirror.w;
        // polished stone gives a clear reflection, frosted marble a soft wide one
        vec4 mir = isLight > .5
          ? .25 * (textureLod(mirrorMap, muv + vec2(.004, .002), 3.0) + textureLod(mirrorMap, muv + vec2(-.004, .003), 3.0) + textureLod(mirrorMap, muv + vec2(.001, -.005), 3.0) + textureLod(mirrorMap, muv, 2.0))
          : textureLod(mirrorMap, muv, 0.0);
        outgoingLight -= reflectedLight.directSpecular * mix(.80, .55, isLight);   // keep the low sun a sheen, not a flare
        outgoingLight -= reflectedLight.indirectSpecular * mir.a;
        outgoingLight = max(outgoingLight, 0.0) + mir.rgb * mix(fres * 1.7 + .05, fres * .55, isLight) * (1.0 - line);
        #include <opaque_fragment>`)
  }
  return m
}

/* The carved frame: black stone, warmed from below by the ember light held in the cloud. */
export function frameMaterial(black: THREE.Texture, ember: { value: number }) {
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, envMapIntensity: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.14 })
  m.onBeforeCompile = (s) => {
    s.uniforms.blackMap = { value: black }; s.uniforms.ember = ember
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; varying vec3 vFace;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vFace = normal;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; varying vec3 vFace; uniform sampler2D blackMap; uniform float ember;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 w3 = pow(abs(normalize(vFace)), vec3(4.0)); w3 /= w3.x + w3.y + w3.z;
        float dark = texture2D(blackMap, vWorld.zy * .3).r * w3.x + texture2D(blackMap, vWorld.xz * .3 + .37).r * w3.y + texture2D(blackMap, vWorld.xy * .3 + .71).r * w3.z;
        diffuseColor.rgb = vec3(.0045, .0046, .0050) + vec3(.13, .125, .115) * dark * dark;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 f = normalize(vFace);
        float side = 1.0 - smoothstep(.35, .95, f.y);
        float up = vWorld.y + ${BOARD_DEPTH.toFixed(2)};
        float along = abs(vWorld.x) > abs(vWorld.z) ? vWorld.z : vWorld.x;
        float beat = .55 + .45 * pow(.5 + .5 * sin(along * 3.1416 + (abs(vWorld.x) > abs(vWorld.z) ? 1.2 : 0.0)), 2.0);
        // light comes from below, so the undersides of the carving catch it most
        vec3 outward = abs(vWorld.x) > abs(vWorld.z) ? vec3(sign(vWorld.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vWorld.z));
        float catchIt = .10 + 1.5 * pow(max(dot(f, normalize(outward - vec3(0.0, .75, 0.0))), 0.0), 2.6);
        totalEmissiveRadiance += side * catchIt * beat * ember * (vec3(1.0, .30, .055) * exp(-up / .26) * 1.5 + vec3(.9, .30, .07) * exp(-up / .7) * .10);`)
      .replace('#include <opaque_fragment>', `
        outgoingLight = max(outgoingLight - reflectedLight.directSpecular * .85 - clearcoatSpecularDirect * material.clearcoat * .85, 0.0);
        #include <opaque_fragment>`)
  }
  return m
}

export function goldMaterial() {
  return new THREE.MeshStandardMaterial({ color: '#c6a15b', metalness: 1, roughness: 0.26, envMapIntensity: 1.5, emissive: '#c6a15b', emissiveIntensity: 0.10 })
}
