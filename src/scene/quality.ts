import type { Grade } from '@/stores/settings'

export type Quality = {
  pixels: number          // highest pixel ratio on a large screen
  dots: number            // a small screen may go higher, up to this many dots in all
  clouds: number          // size of the cloud picture against the screen
  mirror: number          // size of the reflection in the board
  behind: number          // size of the picture the glass looks through
  walls: number           // size of the picture of the far glass walls
  slim: boolean           // the pieces themselves are light twins too, not only their reflections: a phone is too small to show the difference
  whole: boolean          // everything is drawn anew in every frame, also when nothing moves
  effects: boolean        // glow around bright light; costs about a third of the frame on built-in graphics
  spread: boolean         // glass splits colours slightly
  focus: boolean          // soft background in the close view
}

export const QUALITY: Record<Grade, Quality> = {
  lite: { pixels: .75, dots: 4.4e5, clouds: .17, mirror: .22, behind: .3, walls: .5, slim: true, whole: false, effects: false, spread: false, focus: false },     // phones, on auto
  low: { pixels: 1, dots: 6e5, clouds: .22, mirror: .25, behind: .35, walls: .6, slim: true, whole: false, effects: false, spread: false, focus: false },
  medium: { pixels: 1.25, dots: 1.1e6, clouds: .27, mirror: .33, behind: .45, walls: 1, slim: false, whole: false, effects: false, spread: false, focus: false },
  high: { pixels: 2, dots: 0, clouds: .42, mirror: .7, behind: 1, walls: 1, slim: false, whole: true, effects: true, spread: true, focus: true },
}

export const pixelsFor = ({ pixels, dots }: Quality, area: number) => Math.min(2, Math.max(pixels, Math.sqrt(dots / area)))
