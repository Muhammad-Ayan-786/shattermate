import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { Server, type Socket } from 'socket.io'
import type { z } from 'zod'
import { PROTOCOL, type FromServer, type OnlineRefusal, type ToServer } from '../src/core/online'
import { addressOf, Limiter } from './limits'
import { MESSAGES } from './messages'
import { Rooms, type Link, type Place, type Placed } from './rooms'

export type Options = {
  port: number
  sites: string[]               // the addresses of the game itself. Pages from anywhere else are turned away
  proxies?: number              // how many of the host's own proxies stand in front
  limits?: Partial<typeof LIMITS>
}
const LIMITS = { create: 10, codes: 30, span: 600_000, connections: 10, messages: 20, quick: 10_000 }
const LONGEST = 4096            // bytes in one message

type Data = { address: string; place: Place | null; link: Link }
type Line = Socket<ToServer, FromServer, Record<string, never>, Data>

export async function startServer({ port, sites, proxies = 0, limits }: Options) {
  const most = { ...LIMITS, ...limits }, rooms = new Rooms(), open = new Map<string, number>()
  const creating = new Limiter(most.create, most.span), trying = new Limiter(most.codes, most.span), talking = new Limiter(most.messages, most.quick)

  const app = express().disable('x-powered-by')
  app.get('/health', (_request, response) => { response.json({ ok: true, protocol: PROTOCOL }) })
  app.use((_request, response) => { response.status(404).json({ ok: false }) })
  const http = createServer(app)

  const io = new Server<ToServer, FromServer, Record<string, never>, Data>(http, {
    maxHttpBufferSize: LONGEST, pingInterval: 10_000, pingTimeout: 8_000, serveClient: false,
    cors: { origin: sites },
    // browsers do not apply CORS to WebSockets, so the site is checked here as well
    allowRequest: (request, answer) => answer(null, sites.includes(request.headers.origin ?? '')),
  })
  io.use((line, next) => {
    if (line.handshake.auth.v !== PROTOCOL) return next(new Error('old-page'))
    const address = addressOf(line.request, proxies)
    if ((open.get(address) ?? 0) >= most.connections) return next(new Error('too-many'))
    line.data.address = address
    next()
  })

  io.on('connection', (line: Line) => {
    const { data } = line, { address } = data
    open.set(address, (open.get(address) ?? 0) + 1)
    data.place = null
    data.link = { tell: (event, ...what) => { line.emit(event, ...what) } }

    // every message is counted, also those nobody listens to
    let refused = 0
    line.use((packet, next) => {
      if (talking.take(line.id)) return next()
      const reply: unknown = packet.at(-1)
      if (typeof reply === 'function') reply({ ok: false, reason: 'too-many' })
      if (++refused > most.messages) line.disconnect(true)
    })

    /* Checks the shape first. A mistake in here must never stop the server for everybody else. */
    function on<E extends keyof typeof MESSAGES>(event: E, answer: (ask: z.output<(typeof MESSAGES)[E]>) => object | { ok: false; reason: OnlineRefusal }) {
      line.on(event as string as never, ((ask: unknown, reply: unknown) => {
        if (typeof reply !== 'function') return
        const checked = MESSAGES[event].safeParse(ask)
        if (!checked.success) return reply({ ok: false, reason: 'malformed' })
        try { reply(answer(checked.data as z.output<(typeof MESSAGES)[E]>)) }
        catch (e) { console.error(`${event} failed`, e); reply({ ok: false, reason: 'malformed' }) }
      }) as never)
    }
    const stand = () => { if (data.place) rooms.leave(data.place, data.link); data.place = null }
    const seat = (found: Placed | { ok: false; reason: OnlineRefusal }) => {
      if (!found.ok) return found
      const { place, ...answer } = found
      if (data.place && data.place.room !== place.room) stand()                // one connection, one seat
      data.place = place
      return answer
    }

    on('create', ({ limit, side }) => (creating.take(address) ? seat(rooms.create(limit, side, data.link)) : { ok: false, reason: 'too-many' }))
    /* Only codes and keys that do not exist count as tries, so a poor connection may come back as often as it needs. */
    const guess = <R extends { ok: true } | { ok: false; reason: OnlineRefusal }>(look: () => R) => {
      if (!trying.allows(address)) return { ok: false as const, reason: 'too-many' as const }
      const found = look()
      if (!found.ok && found.reason === 'gone') trying.take(address)
      return found
    }
    on('look', ({ code }) => guess(() => rooms.look(code)))
    on('join', ({ code, key }) => (data.place?.room.code === code ? { ok: false, reason: 'full' } : seat(guess(() => rooms.join(code, key, data.link)))))       // nobody plays themselves
    on('return', ({ code, key }) => seat(guess(() => rooms.back(code, key, data.link))))
    const seated = <R extends object>(act: (place: Place) => R) => (data.place ? act(data.place) : { ok: false as const, reason: 'gone' as const })
    on('move', (move) => seated((place) => rooms.move(place, data.link, move)))
    on('resign', () => seated((place) => rooms.resign(place, data.link)))
    on('draw', () => seated((place) => rooms.draw(place, data.link)))
    on('decline', () => seated((place) => rooms.decline(place, data.link)))
    on('rematch', () => seated((place) => rooms.rematch(place, data.link)))
    on('react', ({ say }) => seated((place) => rooms.react(place, data.link, say)))
    on('finish', () => seated((place) => rooms.stopWaiting(place, data.link)))
    on('leave', () => { stand(); return { ok: true } })

    line.on('disconnect', () => {
      if (data.place) rooms.away(data.place, data.link)
      const left = open.get(address)! - 1
      if (left) open.set(address, left)
      else open.delete(address)
    })
  })

  const sweeping = setInterval(() => { rooms.sweep(); creating.forget(); trying.forget(); talking.forget() }, 1000)
  await new Promise<void>((ready, failed) => { http.once('error', failed); http.listen(port, ready) })
  return {
    port: (http.address() as AddressInfo).port, rooms,
    async close() { clearInterval(sweeping); rooms.closeAll(); await io.close() },
  }
}
