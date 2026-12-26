import type { Grade } from '@/stores/settings'

export type Device = 'phone' | 'tablet' | 'computer'

/* A phone is what is touched and narrower than any tablet, whichever way it is held. */
export function deviceOf(touch: boolean, width: number, height: number): Device {
  return !touch ? 'computer' : Math.min(width, height) < 600 ? 'phone' : 'tablet'
}
export const thisDevice = () => (typeof screen === 'undefined' ? 'computer' : deviceOf(matchMedia('(pointer: coarse)').matches, screen.width, screen.height))

/* Where auto begins: what it chose last time, or a careful guess. A phone never begins above Low. */
export function firstLevel(device: Device, last: Grade | null): Grade {
  if (device === 'phone') return last === 'low' ? 'low' : 'lite'
  return last && last !== 'lite' ? last : device === 'tablet' ? 'low' : 'medium'
}
