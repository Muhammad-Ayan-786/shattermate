import type { QualityName } from '@/stores/settings'

export type Watch = {
  level: QualityName
  fps: number[]             // the last three seconds
  work: number | null       // milliseconds the graphics card needs for a frame, if known
  phone: boolean
  top: QualityName          // a level that was too much before is not tried again
}

export function judge({ level, fps, work, phone, top }: Watch): QualityName {
  if (fps.length < 3) return level
  const usual = [...fps].sort((a, b) => a - b)[1], spare = work !== null && work < 10       // slow, yet hardly working: the browser holds it back, as when saving power
  if (usual < (phone ? 28 : 45) && !spare) return level === 'high' ? 'medium' : 'low'
  if (level === 'low' && top !== 'low' && usual >= 55) return 'medium'
  if (level === 'medium' && top === 'high' && !phone && usual >= 57 && work !== null && work < 5) return 'high'
  return level
}
