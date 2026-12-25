import { expect, test } from 'vitest'
import { judge, type Watch } from '@/scene/judge'
import { pixelsFor, QUALITY } from '@/scene/quality'

const watch = (w: Partial<Watch>): Watch => ({ level: 'medium', fps: [60, 60, 60], work: null, phone: false, top: 'high', ...w })

test('auto quality waits for three readings and ignores one bad second', () => {
  expect(judge(watch({ fps: [12, 12] }))).toBe('medium')
  expect(judge(watch({ fps: [60, 9, 60] }))).toBe('medium')
})

test('auto quality goes down one level at a time', () => {
  expect(judge(watch({ level: 'high', fps: [30, 31, 29] }))).toBe('medium')
  expect(judge(watch({ fps: [30, 31, 29] }))).toBe('low')
  expect(judge(watch({ fps: [30, 31, 29], phone: true }))).toBe('medium')
  expect(judge(watch({ level: 'low', fps: [10, 10, 10] }))).toBe('low')
})

test('a frame rate held back by the browser is no reason to go down', () => {
  expect(judge(watch({ fps: [30, 30, 30], work: 4 }))).toBe('medium')
})

test('auto quality goes up only with room to spare, and never to a level that failed', () => {
  expect(judge(watch({ level: 'low' }))).toBe('medium')
  expect(judge(watch({ level: 'low', top: 'low' }))).toBe('low')
  expect(judge(watch({ work: null }))).toBe('medium')
  expect(judge(watch({ work: 11 }))).toBe('medium')
  expect(judge(watch({ work: 3 }))).toBe('high')
  expect(judge(watch({ work: 3, top: 'medium' }))).toBe('medium')
  expect(judge(watch({ work: 3, phone: true }))).toBe('medium')
})

test('small screens are drawn sharper, large ones as before', () => {
  expect(pixelsFor(QUALITY.medium, 1920 * 1080)).toBe(1.25)
  expect(pixelsFor(QUALITY.low, 1920 * 1080)).toBe(1)
  expect(pixelsFor(QUALITY.medium, 375 * 812)).toBeCloseTo(1.9, 1)
  expect(pixelsFor(QUALITY.high, 375 * 812)).toBe(2)
})
