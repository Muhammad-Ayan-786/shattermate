import { expect, test } from 'vitest'
import { RATE, SOUNDS, space } from '@/audio/synth'

test.each(Object.entries(SOUNDS))('%s is clean', (_, build) => {
  const s = build(), peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  expect(s.every(Number.isFinite)).toBe(true)
  expect(peak).toBeGreaterThan(.08); expect(peak).toBeLessThanOrEqual(.8)
  expect(Math.abs(s[s.length - 1])).toBeLessThan(.001)               // ends in silence: no click
  expect(Math.abs(s.reduce((a, v) => a + v, 0) / s.length)).toBeLessThan(.01)
  expect(s.length / RATE).toBeLessThanOrEqual(5)
})
test('the echo dies away', () => {
  const s = space(), loud = (a: number, b: number) => Math.hypot(...Array.from(s.slice(a * RATE, b * RATE)).slice(0, 4000))
  expect(loud(2.2, 2.3)).toBeLessThan(loud(.1, .2) * .1)
})
