import { create } from 'zustand'

export type ViewName = 'seat' | 'low' | 'close' | 'above'
export type Side = 'w' | 'b'
export type QualityName = 'low' | 'medium' | 'high'

type View = {
  view: ViewName
  side: Side
  /* counts requests, so choosing the same view again still resets the camera */
  asked: number
  quality: QualityName
  ready: boolean
  speed: { fps: number; width: number; height: number } | null
  show: (view: ViewName) => void
  turn: () => void
  setQuality: (quality: QualityName) => void
  setReady: () => void
}

const ask = new URLSearchParams(location.search)
const pick = <T extends string>(value: string | null, all: readonly T[], otherwise: T) => (all.includes(value as T) ? (value as T) : otherwise)

export const useView = create<View>((set) => ({
  view: pick(ask.get('view'), ['seat', 'low', 'close', 'above'], 'low'),
  side: pick(ask.get('side'), ['w', 'b'], 'w'),
  asked: 0,
  quality: pick(ask.get('quality'), ['low', 'medium', 'high'], 'medium'),
  ready: false,
  speed: null,
  show: (view) => set((s) => ({ view, asked: s.asked + 1 })),
  turn: () => set((s) => ({ side: s.side === 'w' ? 'b' : 'w' })),
  setQuality: (quality) => set({ quality }),
  setReady: () => set({ ready: true }),
}))
