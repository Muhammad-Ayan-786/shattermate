import type { Grade } from '@/stores/settings'
import type { Device } from './device'

export type Watch = {
  level: Grade
  fps: number[]             // the last three seconds
  work: number | null       // milliseconds the graphics card needs for a frame, if known
  device: Device
  top: Grade          // a level that was too much before is not tried again
}

export function judge({ level, fps, work, device, top }: Watch): Grade {
  if (fps.length < 3) return level
  const usual = [...fps].sort((a, b) => a - b)[1], spare = work !== null && work < 10       // slow, yet hardly working: the browser holds it back, as when saving power
  // a phone runs on its battery and slows down when it gets warm: smooth comes before fine, and Low is the most it does by itself
  if (device === 'phone') return level === 'lite' ? (top !== 'lite' && usual >= 57 ? 'low' : 'lite') : level !== 'low' ? 'low' : usual < 50 ? 'lite' : 'low'
  if (level === 'lite') return 'low'
  if (usual < (device === 'tablet' ? 28 : 45) && !spare) return level === 'high' ? 'medium' : 'low'
  if (level === 'low' && top !== 'low' && usual >= 55) return 'medium'
  if (level === 'medium' && top === 'high' && device === 'computer' && usual >= 57 && work !== null && work < 5) return 'high'
  return level
}
