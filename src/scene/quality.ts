import type { QualityName } from '@/stores/settings'

export type Quality = {
  pixels: number          // highest pixel ratio
  clouds: number          // size of the cloud picture against the screen
  mirror: number          // size of the reflection in the board
  behind: number          // size of the picture the glass looks through
  walls: number           // size of the picture of the far glass walls
  effects: boolean        // glow around bright light; costs about a third of the frame on built-in graphics
  spread: boolean         // glass splits colours slightly
  focus: boolean          // soft background in the close view
}

export const QUALITY: Record<QualityName, Quality> = {
  low: { pixels: 1, clouds: .22, mirror: .25, behind: .35, walls: .6, effects: false, spread: false, focus: false },
  medium: { pixels: 1.25, clouds: .27, mirror: .33, behind: .45, walls: 1, effects: false, spread: false, focus: false },
  high: { pixels: 2, clouds: .42, mirror: .7, behind: 1, walls: 1, effects: true, spread: true, focus: true },
}
