import { expect, test } from 'vitest'
import { deviceOf, firstLevel } from '@/scene/device'
import { judge, type Watch } from '@/scene/judge'
import { pixelsFor, QUALITY } from '@/scene/quality'

const watch = (w: Partial<Watch>): Watch => ({ level: 'medium', fps: [60, 60, 60], work: null, device: 'computer', top: 'high', ...w })

test('auto quality waits for three readings and ignores one bad second', () => {
  expect(judge(watch({ fps: [12, 12] }))).toBe('medium')
  expect(judge(watch({ fps: [60, 9, 60] }))).toBe('medium')
})

test('auto quality goes down one level at a time', () => {
  expect(judge(watch({ level: 'high', fps: [30, 31, 29] }))).toBe('medium')
  expect(judge(watch({ fps: [30, 31, 29] }))).toBe('low')
  expect(judge(watch({ fps: [30, 31, 29], device: 'tablet' }))).toBe('medium')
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
  expect(judge(watch({ work: 3, device: 'tablet' }))).toBe('medium')
})

test('a phone stays light: up to Low when that is smooth, back at the first sign of trouble', () => {
  const phone = (w: Partial<Watch>) => judge(watch({ device: 'phone', top: 'low', ...w }))
  expect(phone({ level: 'lite' })).toBe('low'); expect(phone({ level: 'lite', fps: [50, 52, 51] })).toBe('lite'); expect(phone({ level: 'lite', top: 'lite' })).toBe('lite')
  expect(phone({ level: 'low' })).toBe('low'); expect(phone({ level: 'low', fps: [44, 46, 45] })).toBe('lite'); expect(phone({ level: 'medium' })).toBe('low')
})

test('phones, tablets and computers are told apart, and begin where they should', () => {
  expect(deviceOf(true, 390, 844)).toBe('phone'); expect(deviceOf(true, 844, 390)).toBe('phone')
  expect(deviceOf(true, 800, 1280)).toBe('tablet'); expect(deviceOf(false, 500, 500)).toBe('computer')
  expect(firstLevel('phone', null)).toBe('lite'); expect(firstLevel('phone', 'medium')).toBe('lite'); expect(firstLevel('phone', 'low')).toBe('low')
  expect(firstLevel('tablet', null)).toBe('low'); expect(firstLevel('tablet', 'medium')).toBe('medium'); expect(firstLevel('computer', null)).toBe('medium')
})

test('small screens are drawn sharper, large ones as before', () => {
  expect(pixelsFor(QUALITY.medium, 1920 * 1080)).toBe(1.25)
  expect(pixelsFor(QUALITY.low, 1920 * 1080)).toBe(1)
  expect(pixelsFor(QUALITY.medium, 375 * 812)).toBeCloseTo(1.9, 1)
  expect(pixelsFor(QUALITY.high, 375 * 812)).toBe(2)
})
