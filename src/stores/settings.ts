import { create } from 'zustand'

export type Track = 'all' | 'skyward' | 'shadows-and-dust' | 'aurora'

/* The player's choices. They are remembered between visits from phase 4. */
type Settings = {
  swing: boolean         // in two-player games the camera goes round to whoever moves next
  dim: boolean           // the screen darkens for a moment while it does
  sound: number          // loudness of the effects, 0 to 1
  music: number          // loudness of the music, 0 to 1
  track: Track
  set: (change: Partial<Omit<Settings, 'set'>>) => void
}

export const useSettings = create<Settings>((set) => ({ swing: true, dim: false, sound: .7, music: .5, track: 'all', set }))
