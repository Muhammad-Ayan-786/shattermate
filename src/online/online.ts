import type { Socket } from 'socket.io-client'
import { create } from 'zustand'
import type { Game } from '@/core/game'
import { PROTOCOL, type FromServer, type OnlineMove, type OnlineRefusal, type RoomView, type ToServer } from '@/core/online'
import { gameFrom } from '@/core/record'
import type { Limit, MoveMessage, Seats, Side } from '@/core/types'
import { postMoves, usePlay } from '@/stores/game'
import { dropKey, keepKey, keyFor } from './keys'

/* The connection to the server, and the room this player is in. It lives beside the pages, so going to Settings does not end it.
   The server decides. A move shows here at once, and the board goes back if the server says no. */

export type Trouble = 'gone' | 'full' | 'moved-elsewhere' | 'old-page' | 'too-many' | 'busy' | 'stopped' | 'no-answer'
type Online = {
  line: 'off' | 'connecting' | 'on' | 'lost'
  code: string | null                                // the room this page is about
  room: RoomView | null                              // null until this player sits in it
  offer: { limit: Limit | null; side: Side } | null  // what a friend sees before joining
  game: Game | null                                  // a new object when another position must be shown
  trouble: Trouble | null
}
const NOTHING: Online = { line: 'off', code: null, room: null, offer: null, game: null, trouble: null }
export const useOnline = create<Online>(() => NOTHING)
const { getState: now, setState: set } = useOnline

/* Published pages are told the address when they are built. Otherwise it is this same computer. */
const SERVER = (import.meta.env.VITE_SERVER as string | undefined) || `${location.protocol}//${location.hostname}:3001`
const ANSWER = 8000, PROBE = 2500                    // milliseconds to wait for one answer, and to see whether the line still lives
const FIRST = 20_000, AGAIN = 4000                   // for one attempt to connect. The first may have to wake the server

let socket: Socket<FromServer, ToServer> | null = null, opening: Promise<void> | null = null
let sent: OnlineMove | null = null                   // the move the server has not confirmed yet

/* Everything that ends in a message for the player. */
const TROUBLE: Partial<Record<OnlineRefusal, Trouble>> = { gone: 'gone', full: 'full', 'moved-elsewhere': 'moved-elsewhere', 'too-many': 'too-many', busy: 'busy' }
function stop(trouble: Trouble) {
  close()
  set({ trouble, line: 'off' })
}
function close() {
  socket?.removeAllListeners(); socket?.disconnect()
  socket = null; opening = null; sent = null
}

/* Resolves when the line is open for the first time. After that it mends itself. */
function connect(): Promise<void> {
  return (opening ??= (async () => {
    set({ line: 'connecting', trouble: null })
    const { io } = await import('socket.io-client')
    await new Promise<void>((ready) => {
      const s: Socket<FromServer, ToServer> = io(SERVER, { auth: { v: PROTOCOL }, transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelay: 500, reconnectionDelayMax: 2000, timeout: FIRST })
      socket = s
      s.on('connect', () => { if (now().line === 'lost') void greet(); else set({ line: 'on' }); s.io.timeout(AGAIN); ready() })
      s.on('connect_error', (e) => {
        if (s.active) return                         // it tries again by itself
        if (e.message === 'old-page') stop('old-page')
        else if (e.message === 'too-many') stop('too-many')
        else setTimeout(() => { if (socket === s) s.connect() }, 3000)
      })
      s.on('disconnect', () => {
        set({ line: 'lost' })
        if (!s.active) setTimeout(() => { if (socket === s) s.connect() }, 1000)
      })
      s.on('room', take)
      s.on('friend', (friend) => { const { room } = now(); if (room) set({ room: { ...room, friend } }) })
      s.on('move', arrived)
      s.on('end', ({ gameId, result, clock }) => {
        const { game } = now()
        if (game?.id !== gameId) return
        game.restore(clock, result); show()
      })
      s.on('closed', () => stop(now().game?.state.result ? 'gone' : 'stopped'))
      s.on('replaced', () => stop('moved-elsewhere'))
    })
  })())
}

type Asked = { [E in keyof ToServer]: Parameters<Parameters<ToServer[E]>[1]>[0] }
async function ask<E extends keyof ToServer>(event: E, data: Parameters<ToServer[E]>[0], wait = ANSWER): Promise<Asked[E] | { ok: false; reason: 'no-answer' }> {
  try { return await (socket!.timeout(wait) as unknown as { emitWithAck: (e: string, d: unknown) => Promise<Asked[E]> }).emitWithAck(event, data) }
  catch { return { ok: false, reason: 'no-answer' } }
}

/* The phone has a signal again, or the player comes back to the page. The line can be dead without anybody having noticed.
   When it is known to be lost there is nothing to do: it tries again every few seconds by itself. */
async function check() {
  const line = socket, { code } = now()
  if (!line?.connected || !code || document.hidden) return
  const answer = await ask('look', { code }, PROBE)                  // any answer will do
  if (!answer.ok && answer.reason === 'no-answer' && line === socket) line.io.engine.close()
}
addEventListener('online', () => void check())
document.addEventListener('visibilitychange', () => void check())

/* Says who this is: somebody with a seat gets everything back, anybody else sees what is offered. */
async function greet() {
  const { code } = now(), line = socket
  if (!code) return set({ line: 'on' })
  const key = keyFor(code), answer = key ? await ask('return', { code, key }) : await ask('look', { code })
  if (line !== socket || now().code !== code) return               // the player has gone elsewhere meanwhile
  if (!answer.ok) {
    if (answer.reason === 'no-answer') { if (line?.connected) stop('no-answer'); return }
    if (answer.reason === 'gone' && key) dropKey(code)
    return stop(TROUBLE[answer.reason] ?? 'no-answer')
  }
  if ('room' in answer) take(answer.room)
  else set({ line: 'on', offer: { limit: answer.limit, side: answer.side } })
}

/* The whole room, as the server sees it. */
function take(room: RoomView) {
  const time = Date.now(), seats: Seats = room.side === 'w' ? { w: 'human', b: 'friend' } : { w: 'friend', b: 'human' }
  const next = room.game && gameFrom({ ...room.game, seats }), was = now().game
  if (!next) { sent = null; return set({ line: 'on', room, offer: null }) }
  next.keepsTime = false
  next.run(true, time)
  // a move made just as the line broke never arrived: it is sent again
  const again = sent?.gameId === next.id && sent.ply === next.state.moves.length && next.play({ ...sent, sentAt: time }).ok ? sent : null
  sent = null
  const same = was?.id === next.id && was.state.fen === next.state.fen && was.state.moves.length === next.state.moves.length
  if (same) {
    if (next.state.result && !was.state.result) was.restore(next.state.clock, next.state.result)
    else was.setClock(next.state.clock, time)
  }
  set({ line: 'on', room, offer: null, game: same ? was : next })
  if (same) show()
  if (again) void send(again)
}
/* The game may be on the board, or behind another page. */
const show = () => { if (usePlay.getState().mode === 'online') usePlay.getState().refresh() }

function arrived(message: MoveMessage) {
  const { game } = now(), time = Date.now(), move = { ...message, sentAt: time }
  if (game?.id === message.gameId && message.ply < game.state.moves.length) return          // known already
  const { mode, submit } = usePlay.getState()
  if (!game || !(mode === 'online' ? submit(move) : game.play(move).ok)) return void greet()
  game.setClock(message.clock ?? null, time); show()
}

async function send(move: OnlineMove) {
  sent = move
  if (!socket?.connected) return                     // it goes when the line is back
  const answer = await ask('move', move), { game } = now()
  if (sent !== move) return
  if (answer.ok) {
    sent = null
    if (game?.state.moves.length === move.ply + 1) { game.setClock(answer.clock, Date.now()); show() }
  } else if (answer.reason === 'moved-elsewhere' || answer.reason === 'gone') stop(answer.reason)
  else {
    if (answer.reason !== 'no-answer') sent = null   // refused: the true position comes back
    if (socket?.connected) void greet()
  }
}
postMoves(({ v, gameId, ply, by, from, to, promotion }) => { void send({ v, gameId, ply, by, from, to, ...(promotion && { promotion }) }) })

/* Leaves a room for good, or an invitation that was only looked at. */
export function leave() {
  const { code, room } = now()
  if (room && socket?.connected) socket.emit('leave', {}, () => {})
  if (code && room) dropKey(code)
  close(); set(NOTHING)
}
export async function createRoom(limit: Limit | null, side: Side | 'any'): Promise<string | null> {
  leave()
  await connect()
  const mine = socket, answer = await ask('create', { limit, side })
  if (mine !== socket) return null
  if (!answer.ok) { stop(TROUBLE[answer.reason as OnlineRefusal] ?? 'no-answer'); return null }
  keepKey(answer.room.code, answer.key)
  set({ code: answer.room.code }); take(answer.room)
  return answer.room.code
}
/* Opens the page of a room: back to one's own seat, or to look at the invitation. */
export async function visit(code: string) {
  if (now().code === code && !now().trouble) return
  if (now().code !== code) leave()
  set({ ...NOTHING, code })
  await connect()
  if (now().code === code) await greet()
}
export async function join() {
  const { code } = now()
  if (!code || !socket) return
  const mine = socket, answer = await ask('join', { code })
  if (mine !== socket) return
  if (!answer.ok) return stop(TROUBLE[answer.reason as OnlineRefusal] ?? 'no-answer')
  keepKey(code, answer.key); take(answer.room)
}
