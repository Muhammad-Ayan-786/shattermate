import * as THREE from 'three'
import type { ThemeName } from '@/stores/settings'
import type { ViewSpec } from '../camera/views'

type RGB = [number, number, number]
export type Panel = { color: string; power: number; size: [number, number]; at: RGB }

export type Theme = {
  name: ThemeName
  sun: THREE.Vector3             // where the light, or the moon, stands in the sky
  light: { color: string; power: number; at: RGB }          // the one that throws shadows
  fill: { color: string; power: number }
  exposure: number
  clouds: null | {               // null: there is no sky here
    shade: RGB; lit: RGB; edge: RGB            // cloud in shadow, cloud in open light, and the rim that faces the light
    gaps: boolean                              // openings that look down into the night
    stars: number                              // how crowded the sky is, 0 for none
    sun: boolean; moon: boolean; aurora: boolean
  }
  below: { cloud: RGB; warm: RGB }             // what the glass sees beneath it
  panels: Panel[]                              // soft lamps that draw the long highlights on the pieces
  ember: number                                // strength of the glow under the board
  mist: { cool: RGB; warm: RGB; amount: number }
  patch: { tint: RGB; reach: number }          // light gathered by the glass pieces and thrown on the stone
  views?: Partial<Record<'menu' | 'setup' | 'end', Partial<ViewSpec>>>       // cameras that take in more of the sky
}

const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize()

export const THEMES: Record<ThemeName, Theme> = {
  dusk: {
    name: 'dusk', sun: dir(-.955, .150, -.25), exposure: 1.15,
    light: { color: '#ffd2a4', power: 1.75, at: [-15, 6.4, -4.7] }, fill: { color: '#cfdde0', power: .5 },
    clouds: { shade: [.034, .104, .178], lit: [.066, .1353, .198], edge: [.24, .144, .072], gaps: false, stars: 0, sun: true, moon: false, aurora: false },
    below: { cloud: [.050, .066, .074], warm: [.150, .110, .070] },
    panels: [
      { color: '#ffe2b8', power: 7, size: [5, 15], at: [-27, 11, -9] },       // the low sun, stretched tall
      { color: '#f3efe6', power: 3.4, size: [13, 5], at: [12, 24, 12] },      // soft light overhead
      { color: '#cfd8d8', power: 1.5, size: [3.5, 18], at: [25, 9, 3] },      // thin cool edge light on the right
    ],
    ember: 1, mist: { cool: [.120, .215, .300], warm: [.42, .235, .125], amount: 1 },
    patch: { tint: [1, 1, 1], reach: .73 },
  },
  night: {
    name: 'night', sun: dir(.12, .165, -.98), exposure: 1.15,
    light: { color: '#cfe0ee', power: 1.15, at: [-7, 9, -12] }, fill: { color: '#a9bcc8', power: .35 },
    clouds: { shade: [.010, .024, .036], lit: [.040, .062, .078], edge: [.30, .36, .41], gaps: true, stars: 1, sun: false, moon: true, aurora: false },
    below: { cloud: [.016, .026, .034], warm: [.030, .038, .044] },
    panels: [
      { color: '#dfeaf2', power: 5, size: [4.5, 15], at: [-25, 12, -13] },
      { color: '#e6edf0', power: 2.4, size: [13, 5], at: [12, 24, 12] },
      { color: '#c8d6dc', power: 1.6, size: [3, 18], at: [25, 9, 3] },
    ],
    ember: .85, mist: { cool: [.050, .078, .098], warm: [.34, .17, .080], amount: .9 },
    patch: { tint: [.52, .72, 1.45], reach: .62 },
    views: {
      menu: { eye: [-6.6, 3.2, 10.6], look: [0, 1.5, 0], fov: 40 },
      setup: { eye: [-3.4, 1.9, 8.8], look: [-.4, 1.35, 1.6], fov: 38 },
      end: { eye: [2.6, 3.2, 11.2], look: [0, 1.4, 0], fov: 40, slide: [0, .09] },
    },
  },
  aurora: {
    name: 'aurora', sun: dir(-.45, .5, -.74), exposure: 1.15,
    light: { color: '#d6e8da', power: 1.1, at: [-10, 9, -10] }, fill: { color: '#b4ccc4', power: .4 },
    clouds: { shade: [.011, .027, .035], lit: [.036, .056, .062], edge: [.05, .085, .075], gaps: false, stars: .7, sun: false, moon: false, aurora: true },
    below: { cloud: [.020, .040, .042], warm: [.030, .056, .050] },
    panels: [
      { color: '#cfeeda', power: 4.6, size: [5, 16], at: [-26, 12, -11] },
      { color: '#e4efe6', power: 2.6, size: [13, 5], at: [12, 24, 12] },
      { color: '#a9d3c4', power: 1.8, size: [3.5, 18], at: [25, 9, 3] },
    ],
    ember: .7, mist: { cool: [.066, .125, .120], warm: [.32, .18, .085], amount: .9 },
    patch: { tint: [.52, .74, 1.30], reach: .62 },
    views: {
      menu: { eye: [-6.6, 3.0, 10.6], look: [0, 1.8, 0], fov: 42 },
      setup: { eye: [-3.4, 1.9, 8.8], look: [-.4, 1.5, 1.6], fov: 40 },
      end: { eye: [3.6, 3.0, 11.0], look: [0, 1.7, 0], fov: 42, slide: [0, .09] },
    },
  },
  hall: {
    name: 'hall', sun: dir(-.52, .76, -.40), exposure: 1.1,
    light: { color: '#ffe3b8', power: 2.1, at: [-9.4, 13.7, -7.2] }, fill: { color: '#d8cfc0', power: .45 },
    clouds: null,
    below: { cloud: [.085, .070, .054], warm: [.20, .160, .110] },
    panels: [
      { color: '#ffe6bd', power: 7.5, size: [9, 12], at: [-19, 27, -14] },      // the hole in the roof
      { color: '#f0e2c8', power: 1.7, size: [3, 20], at: [26, 8, -8] },         // tall gaps between columns
      { color: '#f0e2c8', power: 1.5, size: [3, 20], at: [24, 8, 13] },
      { color: '#f0e2c8', power: 1.7, size: [3, 20], at: [-26, 8, 10] },
    ],
    ember: .55, mist: { cool: [.21, .175, .135], warm: [.36, .23, .13], amount: .5 },
    patch: { tint: [1, 1, 1], reach: .42 },
    views: {
      menu: { eye: [-6.4, 3.0, 10.4], look: [0, 2.0, 0], fov: 46 },
      setup: { eye: [-3.4, 1.9, 8.8], look: [-.4, 1.6, 1.6], fov: 42 },
      end: { eye: [3.8, 3.0, 11.0], look: [0, 2.0, 0], fov: 46, slide: [0, .09] },
    },
  },
}
