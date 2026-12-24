import { create } from 'zustand'
import type { Side } from '@/core/types'

/* menu, setup and end are for the pages around a game */
export type ViewName = 'seat' | 'low' | 'close' | 'above' | 'menu' | 'setup' | 'end' | 'replay'

type View = {
  view: ViewName
  side: Side
  /* counts requests, so choosing the same view again still resets the camera */
  asked: number
  free: boolean          // the camera may be flown anywhere, as in a replay
  settled: number        // how many moves of this game the pieces have finished showing
  ready: boolean
  veiled: boolean        // the scenery is dark for a moment while it changes
  speed: { fps: number; width: number; height: number } | null
  show: (view: ViewName) => void
  face: (side: Side) => void
  setReady: () => void
}

/* ?view= and ?side= on the address, for looking at the same picture twice */
const ask = new URLSearchParams(location.search)
const pick = <T extends string>(value: string | null, all: readonly T[], otherwise: T) => (all.includes(value as T) ? (value as T) : otherwise)

export const PLAY_VIEW = pick<ViewName>(ask.get('view'), ['seat', 'low', 'close', 'above'], 'seat')

export const useView = create<View>((set) => ({
  view: PLAY_VIEW,
  side: pick(ask.get('side'), ['w', 'b'], 'w'),
  asked: 0,
  free: false,
  settled: 0,
  ready: false,
  veiled: false,
  speed: null,
  show: (view) => set((s) => ({ view, asked: s.asked + 1 })),
  face: (side) => set({ side }),
  setReady: () => set({ ready: true, veiled: false }),
}))
