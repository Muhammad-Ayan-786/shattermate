import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Level, Limit, Side } from '@/core/types'

export type Track = 'all' | 'skyward' | 'shadows-and-dust' | 'aurora'
export type ThemeName = 'dusk' | 'night' | 'aurora' | 'hall'
export type QualityName = 'low' | 'medium' | 'high'

/* The player's choices, remembered between visits. */
type Settings = {
  theme: ThemeName
  quality: QualityName
  swing: boolean         // in two-player games the camera goes round to whoever moves next
  dim: boolean           // the screen darkens for a moment while it does
  sound: number          // loudness of the effects, 0 to 1
  music: number          // loudness of the music, 0 to 1
  playing: boolean       // the music runs without end until the player stops it
  track: Track
  limit: Limit | null    // the clock used last
  level: Level           // the computer played last, and from which side
  playAs: Side | 'any'
  takebacks: boolean     // against the computer only
  set: (change: Partial<Omit<Settings, 'set'>>) => void
}

export const useSettings = create<Settings>()(persist(
  (set) => ({ theme: 'dusk', quality: 'medium', swing: true, dim: false, sound: .7, music: .5, playing: true, track: 'all', limit: { minutes: 10, add: 0 }, level: 'easy', playAs: 'w', takebacks: false, set }),
  { name: 'skygambit.settings', version: 1 },
))

// ?quality= and ?theme= on the address, for comparing them
const address = new URLSearchParams(location.search), asked = address.get('quality'), place = address.get('theme')
if (place === 'dusk' || place === 'night' || place === 'aurora' || place === 'hall') useSettings.setState({ theme: place })
if (asked === 'low' || asked === 'medium' || asked === 'high') useSettings.setState({ quality: asked })
