import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client'
import { afterEach } from 'vitest'
import { PROTOCOL, type FromServer, type Reply, type Seated, type ToServer } from '../../src/core/online'
import type { Limit, Side } from '../../src/core/types'
import { startServer, type Options } from '../../server/server'

/* A real server on a free port, and real connections to it. Everything is closed after each test. */
export const SITE = 'http://localhost:5173'
/* A page makes its own key when it joins. */
export const KEY = 'guest-key-0123456789ab'
export type Line = Socket<FromServer, ToServer>
const closing: (() => unknown)[] = []
afterEach(async () => { for (const close of closing.splice(0).reverse()) await close() })

export async function begin({ limits, ...options }: Partial<Options> = {}) {
  const server = await startServer({ port: 0, sites: [SITE], limits: { connections: 100, create: 100, messages: 100_000, ...limits }, ...options })
  closing.push(() => server.close())
  const connect = (origin = SITE, more: Partial<ManagerOptions & SocketOptions> = {}): Line => {
    const line: Line = io(`http://localhost:${server.port}`, { transports: ['websocket'], extraHeaders: { origin }, auth: { v: PROTOCOL }, reconnection: false, forceNew: true, ...more })
    closing.push(() => line.disconnect())
    return line
  }
  const player = async (...how: Parameters<typeof connect>) => { const line = connect(...how), told = await outcome(line); if (told !== 'connected') throw new Error(told); return line }
  const pair = async (limit: Limit | null = null, side: Side = 'w') => {
    const host = await player(), guest = await player(), began = heard(host, 'room')
    const mine = good(await host.emitWithAck('create', { limit, side })), theirs = good(await guest.emitWithAck('join', { code: mine.room.code, key: KEY }))
    return { host, guest, mine: { ...mine, room: await began }, theirs, code: mine.room.code, white: side === 'w' ? host : guest, black: side === 'w' ? guest : host }
  }
  return { ...server, connect, player, pair }
}

export const outcome = (line: Line) => new Promise<string>((done) => { line.once('connect', () => done('connected')); line.once('connect_error', (e) => done(`refused: ${e.message}`)) })
export const heard = <E extends keyof FromServer>(line: Line, event: E) => new Promise<Parameters<FromServer[E]>[0]>((done) => { line.once(event, ((what: never) => done(what)) as never) })
export const good = <T,>(r: Reply<T>) => { if (!r.ok) throw new Error(r.reason); return r }
export type { Seated }
