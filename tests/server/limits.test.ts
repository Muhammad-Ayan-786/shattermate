import type { IncomingMessage } from 'node:http'
import { expect, it } from 'vitest'
import { addressOf, Limiter, network } from '../../server/limits'
import { MESSAGES } from '../../server/messages'

it('allows so many in a stretch of time, for each caller apart, and forgets them after it', () => {
  let now = 0
  const limit = new Limiter(3, 1000, () => now)
  expect([1, 2, 3, 4].map(() => limit.take('a'))).toEqual([true, true, true, false])
  expect(limit.take('b')).toBe(true)
  now = 999; expect(limit.allows('a')).toBe(false)
  now = 1000; expect(limit.take('a')).toBe(true)
  now = 2000; limit.forget(); expect(limit.size).toBe(0)
})

it('believes only the part of the address that the host itself added', () => {
  const from = (header: string | undefined, proxies: number) => addressOf({ headers: { 'x-forwarded-for': header }, socket: { remoteAddress: '10.0.0.1' } } as unknown as IncomingMessage, proxies)
  expect(from('1.1.1.1', 0)).toBe('10.0.0.1')                 // no proxy: the header is somebody's invention
  expect(from('1.1.1.1', 1)).toBe('1.1.1.1')
  expect(from('6.6.6.6, 1.1.1.1', 1)).toBe('1.1.1.1')         // a forged entry in front changes nothing
  expect(from(undefined, 1)).toBe('10.0.0.1')
})

it('counts all addresses of one home as one', () => {
  expect(network('::ffff:9.8.7.6')).toBe('9.8.7.6')
  expect(network('2001:db8:1:2:3:4:5:6')).toBe(network('2001:0DB8:0001:0002::9'))
  expect(network('2001:db8:1:2::1')).not.toBe(network('2001:db8:1:3::1'))
  expect(network('::1')).toBe('0:0:0:0')
})

it('refuses messages of any other shape', () => {
  const move = { v: 1, gameId: 'g', ply: 0, by: 'w', from: 'e2', to: 'e4' }, ok = (kind: keyof typeof MESSAGES, m: unknown) => MESSAGES[kind].safeParse(m).success
  expect(ok('move', move)).toBe(true)
  expect(ok('move', { ...move, promotion: 'q' })).toBe(true)
  for (const wrong of [null, undefined, 7, 'x', [], {}, { ...move, v: 2 }, { ...move, ply: -1 }, { ...move, ply: 1.5 }, { ...move, ply: '0' }, { ...move, by: 'x' }, { ...move, from: 'i9' }, { ...move, from: 'e2\n' }, { ...move, to: ['e4'] },
    { ...move, promotion: 'k' }, { ...move, sentAt: 5 }, { ...move, clock: { w: 1, b: 1 } }, { ...move, gameId: 'g'.repeat(41) }]) expect(ok('move', wrong), JSON.stringify(wrong)).toBe(false)
  expect(ok('create', { limit: null, side: 'any' })).toBe(true)
  for (const limit of [{ minutes: 0, add: 0 }, { minutes: 181, add: 0 }, { minutes: 5, add: 61 }, { minutes: 5 }, { minutes: 1e999, add: 0 }]) expect(ok('create', { limit, side: 'w' }), JSON.stringify(limit)).toBe(false)
  for (const code of ['', 'abcdefghjklm', 'ABCDEFGHJKL0', 'ABCDEFGHJKLMN', '__proto__']) expect(ok('join', { code }), code).toBe(false)
})
