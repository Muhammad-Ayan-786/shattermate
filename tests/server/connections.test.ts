import { describe, expect, it } from 'vitest'
import { PROTOCOL, type OnlineMove } from '../../src/core/online'
import { begin, good, heard, KEY, outcome, SITE } from './connect'

const nobody = { ok: false, reason: 'gone' }
const later = (ms: number) => new Promise((r) => setTimeout(r, ms))
const e4 = (gameId: string, more: Partial<OnlineMove> = {}): OnlineMove => ({ v: 1, gameId, ply: 0, by: 'w', from: 'e2', to: 'e4', ...more })

describe('Who may connect', () => {
  it('the game itself, by either way of connecting', async () => {
    const { connect } = await begin()
    expect(await outcome(connect())).toBe('connected')
    expect(await outcome(connect(SITE, { transports: ['polling'] }))).toBe('connected')
  })
  it('not another website, and not a visitor that hides where it comes from', async () => {
    const { connect } = await begin()
    for (const transports of [['websocket'], ['polling']]) {
      for (const origin of ['https://evil.example', 'http://localhost:5173.evil.example', 'http://localhost:51730', 'null', '']) expect(await outcome(connect(origin, { transports })), `${origin} ${transports}`).toMatch(/^refused/)
      expect(await outcome(connect(undefined, { transports, extraHeaders: {} }))).toMatch(/^refused/)
    }
  })
  it('not a page that is too old', async () => {
    const { connect } = await begin()
    for (const auth of [{ v: 0 }, {}, { v: '1' }]) expect(await outcome(connect(SITE, { auth }))).toBe('refused: old-page')
  })
  it('only so many at once from one address, and a place comes free again', async () => {
    const { connect, player } = await begin({ limits: { connections: 2 } }), first = await player()
    await player()
    expect(await outcome(connect())).toBe('refused: too-many')
    first.disconnect(); await later(100)
    expect(await outcome(connect())).toBe('connected')
  })
  it('the health page answers, everything else is not found', async () => {
    const { port } = await begin(), at = `http://localhost:${port}`
    expect(await (await fetch(`${at}/health`)).json()).toEqual({ ok: true, protocol: PROTOCOL })
    expect((await fetch(`${at}/health`)).headers.get('x-powered-by')).toBeNull()
    for (const path of ['/', '/package.json', '/socket.io/socket.io.js']) expect((await fetch(at + path)).status, path).toBeGreaterThanOrEqual(400)
  })
})

describe('Bad behaviour', () => {
  it('a third visitor is refused, and hears nothing of the game', async () => {
    const { pair, player } = await begin(), { code, white, black, theirs } = await pair(), third = await player(), heardThere: unknown[] = []
    third.onAny((...what) => heardThere.push(what))
    expect(await third.emitWithAck('join', { code, key: 'B'.repeat(22) })).toEqual({ ok: false, reason: 'full' })
    expect(await third.emitWithAck('return', { code, key: 'A'.repeat(22) })).toEqual(nobody)
    expect(await third.emitWithAck('move', e4(theirs.room.game!.id))).toEqual(nobody)
    const arrives = heard(black, 'move')
    good(await white.emitWithAck('move', e4(theirs.room.game!.id))); await arrives; await later(50)
    expect(heardThere).toEqual([])
  })
  it('nobody can join their own room', async () => {
    const { player } = await begin(), host = await player(), { room } = good(await host.emitWithAck('create', { limit: null, side: 'w' }))
    expect(await host.emitWithAck('join', { code: room.code, key: KEY })).toEqual({ ok: false, reason: 'full' })
    expect(await (await player()).emitWithAck('look', { code: room.code })).toMatchObject({ ok: true, side: 'b' })
  })
  it('two friends press Join at the same moment: one gets the seat', async () => {
    const { player } = await begin(), host = await player(), { room: { code } } = good(await host.emitWithAck('create', { limit: null, side: 'w' }))
    const two = await Promise.all([player(), player()]), answers = await Promise.all(two.map((p, i) => p.emitWithAck('join', { code, key: String(i).repeat(22) })))
    expect(answers.map((a) => a.ok).sort()).toEqual([false, true])
  })
  it('two moves at once: only the first counts', async () => {
    const { pair } = await begin(), { white, theirs } = await pair(), id = theirs.room.game!.id
    expect(await Promise.all([white.emitWithAck('move', e4(id)), white.emitWithAck('move', e4(id, { from: 'd2', to: 'd4' }))])).toMatchObject([{ ok: true }, { ok: false, reason: 'out-of-order' }])
  })
  it('nonsense is refused and the game goes on', async () => {
    const { pair } = await begin(), { white, theirs } = await pair(), id = theirs.room.game!.id, raw = white as any
    for (const wrong of [null, 'e4', 12, [], { ...e4(id), sentAt: 1 }, { ...e4(id), to: 'z9' }, { __proto__: null, constructor: 1 }, new Uint8Array(8)]) expect(await raw.emitWithAck('move', wrong)).toEqual({ ok: false, reason: 'malformed' })
    raw.emit('move'); raw.emit('move', e4(id)); raw.emit('move', e4(id), 'not a function'); raw.emit('no-such-message', {}); raw.emit('disconnecting-not', 1)        // without anywhere to answer
    expect((await white.emitWithAck('move', e4(id))).ok).toBe(true)
  })
  it('a message that is too large ends the connection, and nobody else notices', async () => {
    const { pair } = await begin(), { white, black } = await pair(), gone = heard(white, 'disconnect' as never), away = heard(black, 'friend')
    ;(white as any).emit('move', 'x'.repeat(5000))
    await gone
    expect(await away).toBe('away')
    expect(black.connected).toBe(true)
  })
  it('too many messages are refused, and who does not stop is cut off', async () => {
    const { player } = await begin({ limits: { messages: 20 } }), noisy = await player(), calm = await player()
    const answers = await Promise.all(Array.from({ length: 30 }, () => noisy.emitWithAck('leave', {})))
    expect(answers.filter((a) => a.ok)).toHaveLength(20)
    expect(answers.at(-1)).toEqual({ ok: false, reason: 'too-many' })
    const cut = heard(noisy, 'disconnect' as never)
    for (let i = 0; i < 20; i++) (noisy as any).emit('unknown')
    await cut
    expect(await calm.emitWithAck('leave', {})).toEqual({ ok: true })
  })
  it('too many new rooms from one address are refused', async () => {
    const { player } = await begin({ limits: { create: 3 } }), a = await player(), b = await player(), ask = { limit: null, side: 'w' as const }
    for (const who of [a, b, a]) expect((await who.emitWithAck('create', ask)).ok).toBe(true)
    for (const who of [a, b]) expect(await who.emitWithAck('create', ask)).toEqual({ ok: false, reason: 'too-many' })
  })
  it('guessing codes is stopped, but coming back with the right key is not counted', async () => {
    const { pair, player } = await begin({ limits: { codes: 5 } }), { code, mine } = await pair()
    for (let i = 0; i < 8; i++) expect((await (await player()).emitWithAck('return', { code, key: mine.key })).ok).toBe(true)
    const guesser = await player()
    for (let i = 0; i < 5; i++) expect(await guesser.emitWithAck('look', { code: 'ABCDEFGHJKLM' })).toEqual(nobody)
    expect(await guesser.emitWithAck('look', { code })).toEqual({ ok: false, reason: 'too-many' })
    expect(await guesser.emitWithAck('join', { code, key: KEY })).toEqual({ ok: false, reason: 'too-many' })
  })
})

describe('Leaving, draws and another game', () => {
  const begun = async (server: Awaited<ReturnType<typeof begin>>) => {
    const p = await server.pair(), id = p.theirs.room.game!.id
    good(await p.white.emitWithAck('move', e4(id))); good(await p.black.emitWithAck('move', e4(id, { ply: 1, by: 'b', from: 'e7', to: 'e5' })))
    return p
  }
  it('leaving tells the friend at once', async () => {
    const { white, black } = await begun(await begin()), ends = heard(white, 'end')
    good(await black.emitWithAck('leave', {})); black.disconnect()
    expect(await ends).toMatchObject({ result: { kind: 'left', winner: 'w' } })
  })
  it('a draw is agreed, and a new game begins with the colours changed', async () => {
    const { white, black } = await begun(await begin()), offered = heard(black, 'draw'), ends = heard(white, 'end')
    good(await white.emitWithAck('draw', {})); expect(await offered).toBe('theirs')
    good(await black.emitWithAck('draw', {})); expect(await ends).toMatchObject({ result: { kind: 'draw', reason: 'agreed' } })
    const next = heard(white, 'room')
    good(await black.emitWithAck('rematch', {})); good(await white.emitWithAck('rematch', {}))
    const room = await next
    expect(room).toMatchObject({ side: 'b', game: { moves: [] } })
    expect((await black.emitWithAck('move', e4(room.game!.id))).ok).toBe(true)
  })
  it('only the six reactions pass, and strangers can ask for nothing', async () => {
    const server = await begin(), { white, black } = await server.pair(), stranger = await server.player(), said = heard(black, 'reaction')
    expect(await (white as any).emitWithAck('react', { say: 'You are bad at this' })).toEqual({ ok: false, reason: 'malformed' })
    good(await white.emitWithAck('react', { say: 'Good luck' })); expect(await said).toBe('Good luck')
    for (const ask of ['resign', 'draw', 'decline', 'rematch', 'finish'] as const) expect(await stranger.emitWithAck(ask, {}), ask).toEqual(nobody)
  })
})

describe('Losing the connection', () => {
  it('returns in the middle of a game with everything there', async () => {
    const { pair, player } = await begin(), { white, black, theirs, code } = await pair({ minutes: 5, add: 0 }), id = theirs.room.game!.id
    good(await white.emitWithAck('move', e4(id)))
    const away = heard(white, 'friend'); black.disconnect(); expect(await away).toBe('away')
    const here = heard(white, 'friend'), again = await player(), { room } = good(await again.emitWithAck('return', { code, key: theirs.key }))
    expect(await here).toBe('here')
    expect(room).toMatchObject({ side: 'b', friend: 'here', game: { id, moves: [{ from: 'e2', to: 'e4' }] } })
    expect(room.game!.clock!.b).toBeLessThan(300_000)
    const arrives = heard(white, 'move')
    good(await again.emitWithAck('move', e4(id, { ply: 1, by: 'b', from: 'e7', to: 'e5' })))
    expect(await arrives).toMatchObject({ ply: 1, from: 'e7' })
  })
  it('a second window takes the seat from the first', async () => {
    const { pair, player } = await begin(), { white, theirs, mine, code } = await pair(), told = heard(white, 'replaced'), newer = await player()
    good(await newer.emitWithAck('return', { code, key: mine.key })); await told
    expect(await white.emitWithAck('move', e4(theirs.room.game!.id))).toEqual({ ok: false, reason: 'moved-elsewhere' })
    expect((await newer.emitWithAck('move', e4(theirs.room.game!.id))).ok).toBe(true)
  })
  it('a new room lets go of the old one', async () => {
    const server = await begin(), host = await server.player(), ask = { limit: null, side: 'w' as const }
    const first = good(await host.emitWithAck('create', ask)).room.code; good(await host.emitWithAck('create', ask))
    expect(server.rooms.size).toBe(1)
    expect(await (await server.player()).emitWithAck('look', { code: first })).toEqual(nobody)
  })
  it('players are told when the server stops', async () => {
    const server = await begin(), { white, black } = await server.pair(), told = Promise.all([heard(white, 'closed'), heard(black, 'closed')])
    await server.close(); await told
  })
})
