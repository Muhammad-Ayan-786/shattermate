import { create } from 'zustand'
import type { Side } from '@/core/types'
import { firstLevel, thisDevice } from '@/scene/device'
import { useSettings, type Grade, type ThemeName } from './settings'

/* menu, setup and end are for the pages around a game; tour is the landing page, where scrolling moves the camera; clash is the opening */
export type ViewName = 'seat' | 'low' | 'close' | 'above' | 'menu' | 'setup' | 'end' | 'replay' | 'tour' | 'clash'

type View = {
  view: ViewName
  side: Side
  /* counts requests, so choosing the same view again still resets the camera */
  asked: number
  free: boolean          // the camera may be flown anywhere, as in a replay
  place: ThemeName | null       // the landing page shows a theme of its own without changing the player's choice
  settled: number        // how many moves of this game the pieces have finished showing
  ready: boolean
  opening: 'waiting' | 'clash' | 'blast' | 'after' | null       // the opening: dark, the kings meet, they break, the pieces land
  veiled: boolean        // the scenery is dark for a moment while it changes
  speed: { fps: number; width: number; height: number; work: number | null } | null
  level: Grade           // the graphics quality in use while it is on auto
  show: (view: ViewName) => void
  face: (side: Side) => void       // seats the camera at this side, in the ordinary view
  setReady: () => void
}

/* ?view= and ?side= on the address, for looking at the same picture twice */
const ask = new URLSearchParams(location.search)
const pick = <T extends string>(value: string | null, all: readonly T[], otherwise: T) => (all.includes(value as T) ? (value as T) : otherwise)

const PLAYED = new Set<ViewName>(['seat', 'low', 'close', 'above'])
export const PLAY_VIEW = pick<ViewName>(ask.get('view'), ['seat', 'low', 'close', 'above'], 'seat')

export const useView = create<View>((set) => ({
  view: PLAY_VIEW,
  side: pick(ask.get('side'), ['w', 'b'], 'w'),
  asked: 0,
  free: false,
  place: null,
  settled: 0,
  ready: false,
  opening: null,
  veiled: false,
  speed: null,
  level: firstLevel(thisDevice(), useSettings.getState().auto),
  show: (view) => set((s) => ({ view, asked: s.asked + 1 })),
  face: (side) => set((s) => (s.side === side ? s : { side, view: PLAYED.has(s.view) ? 'seat' : s.view })),
  setReady: () => set({ ready: true, veiled: false }),
}))

/* The theme to show now. */
export function useShownTheme(): ThemeName {
  const place = useView((s) => s.place), chosen = useSettings((s) => s.theme)
  return place ?? chosen
}

/* The graphics quality to draw with now. */
export function useQuality(): Grade {
  const chosen = useSettings((s) => s.quality), level = useView((s) => s.level)
  return chosen === 'auto' ? level : chosen
}
