import { create } from 'zustand'
import type { Side } from '@/core/types'

export type ViewName = 'seat' | 'low' | 'close' | 'above'
export type QualityName = 'low' | 'medium' | 'high'

type View = {
  view: ViewName
  side: Side
  /* counts requests, so choosing the same view again still resets the camera */
  asked: number
  quality: QualityName
  settled: number        // how many moves of this game the pieces have finished showing
  ready: boolean
  speed: { fps: number; width: number; height: number } | null
  show: (view: ViewName) => void
  face: (side: Side) => void
  setQuality: (quality: QualityName) => void
  setReady: () => void
}

const ask = new URLSearchParams(location.search)
const pick = <T extends string>(value: string | null, all: readonly T[], otherwise: T) => (all.includes(value as T) ? (value as T) : otherwise)

export const useView = create<View>((set) => ({
  view: pick(ask.get('view'), ['seat', 'low', 'close', 'above'], 'seat'),
  side: pick(ask.get('side'), ['w', 'b'], 'w'),
  asked: 0,
  quality: pick(ask.get('quality'), ['low', 'medium', 'high'], 'medium'),
  settled: 0,
  ready: false,
  speed: null,
  show: (view) => set((s) => ({ view, asked: s.asked + 1 })),
  face: (side) => set({ side }),
  setQuality: (quality) => set({ quality }),
  setReady: () => set({ ready: true }),
}))
