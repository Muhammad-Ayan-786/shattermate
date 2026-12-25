import { beforeEach, expect, test, vi } from 'vitest'
import type { Square } from '@/core/types'

vi.stubGlobal('location', { search: '' })
vi.stubGlobal('matchMedia', () => ({ matches: false }))
const { usePlay } = await import('@/stores/game')
const now = () => usePlay.getState()
const tap = (pieces: Square[], stone: Square | null = pieces.at(-1) ?? null) => now().tap({ pieces, stone })
beforeEach(() => now().start())

test('a tap picks up a piece, another puts it down', () => {
  tap(['e2']); expect(now().chosen).toBe('e2'); expect(now().options.map((o) => o.to).sort()).toEqual(['e3', 'e4'])
  tap([], 'e4'); expect(now().state.moves.at(-1)?.san).toBe('e4'); expect(now().chosen).toBeNull()
})
test('a tap passes through a piece that cannot move to the one behind it', () => {
  tap(['e1', 'e2']); expect(now().chosen).toBe('e2')
})
test('a tap through a tall piece still reaches a marked square', () => {
  tap(['e2']); tap(['e1'], 'e3'); expect(now().state.moves.at(-1)?.san).toBe('e3')
})
test('a piece that cannot move can still be picked up when nothing else is there', () => {
  tap(['a1']); expect(now().chosen).toBe('a1'); expect(now().options).toEqual([])
})
test('the other side cannot be picked up, and tapping away lets go', () => {
  tap(['e7']); expect(now().chosen).toBeNull()
  tap(['g1']); tap([], 'd5'); expect(now().chosen).toBeNull(); expect(now().state.moves).toHaveLength(0)
})
test('a promotion waits for a choice and can be taken back', () => {
  now().start('1n5k/P7/8/8/8/8/8/K7 w - - 0 1')
  tap(['a7']); tap([], 'a8'); expect(now().promoting).toEqual({ from: 'a7', to: 'a8' })
  tap(['a1']); expect(now().promoting).not.toBeNull()
  now().promote(null); expect(now().promoting).toBeNull(); expect(now().state.moves).toHaveLength(0)
  tap(['a7']); tap(['b8']); now().promote('n'); expect(now().state.moves.at(-1)?.san).toBe('axb8=N')
})
test('arrow keys follow the seat and stop at the edge', () => {
  now().step(0, 1); expect(now().cursor).toBe('e2')
  for (let i = 0; i < 9; i++) now().step(1, 0)
  expect(now().cursor).toBe('h2')
})
