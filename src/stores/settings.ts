import { create } from 'zustand'

/* The player's choices. They are remembered between visits from phase 4. */
type Settings = {
  swing: boolean         // in two-player games the camera goes round to whoever moves next
  dim: boolean           // the screen darkens for a moment while it does
  set: (change: Partial<Pick<Settings, 'swing' | 'dim'>>) => void
}

export const useSettings = create<Settings>((set) => ({ swing: true, dim: false, set }))
