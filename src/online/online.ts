import type { Socket } from 'socket.io-client'
import { create } from 'zustand'
import type { Game } from '@/core/game'
import { hasBegun, PROTOCOL, type FromServer, type OnlineMove, type OnlineRefusal, type Reaction, type RoomView, type ToServer } from '@/core/online'
import { gameFrom } from '@/core/record'
import type { Limit, MoveMessage, Seats, Side } from '@/core/types'
import { other, SIDE } from '@/core/words'
import { keepGame } from '@/storage/history'
import { postMoves, usePlay } from '@/stores/game'
import { useSettings } from '@/stores/settings'
import { dropKey, keepKey, keyFor, newKey } from './keys'

/* The connection to the server, and the room this player is in. It lives beside the pages, so going to Settings does not end it.
   The server decides. A move shows here at once, and the board goes back if the server says no. */

export type Trouble = 'gone' | 'full' | 'moved-elsewhere' | 'old-page' | 'too-many' | 'busy' | 'stopped' | 'no-answer' | 'called-off' | 'idle' | 'ended'
type Online = {
  line: 'off' | 'connecting' | 'on' | 'lost'
  code: string | null                                // the room this page is about
  room: RoomView | null                              // null until this player sits in it
  offer: { limit: Limit | null; side: Side } | null  // what a friend sees before joining
  game: Game | null                                  // a new object when another position must be shown
  trouble: Trouble | null
  until: number | null                               // when a friend who is away has lost
  cut: number | null                                 // since when this player's own line is lost
  moved: number                                      // when the last move was made, or the game began
  news: { text: string; at: number } | null          // something to say for a moment
  said: { by: 'you' | 'friend'; say: Reaction; at: number } | null
}
const NOTHING: Online = { line: 'off', code: null, room: null, offer: null, game: null, trouble: null, until: null, cut: null, moved: 0, news: null, said: null }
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
/* After the end nothing is lost when the room goes: the board and the result stay, only a rematch is not possible any more. */
function rest() {
  const { code, room } = now()
  close()
  if (code) dropKey(code)
  set({ line: 'off', room: room && { ...room, friend: 'gone', rematch: null } })
}
const tell = (text: string) => set({ news: { text, at: Date.now() } })
/* Every move goes to History, so that a game that breaks off can still be looked at. */
function keep() { const { game } = now(); if (game && hasBegun(game.state.moves.length)) keepGame(game.state) }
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
        set({ line: 'lost', cut: now().cut ?? Date.now(), until: null })
        if (!s.active) setTimeout(() => { if (socket === s) s.connect() }, 1000)
      })
      s.on('room', take)
      s.on('friend', (friend, left) => {
        const { room, game } = now()
        if (!room) return
        set({ room: { ...room, friend }, until: left === null ? null : Date.now() + left })
        if (room.friend === 'away' && friend === 'here' && !game?.state.result) tell('Your friend is back')
      })
      s.on('draw', (asking) => {
        const { room } = now()
        if (room) set({ room: { ...room, draw: asking === 'declined' ? null : asking } })
        if (asking === 'declined') tell('Your friend wants to play on')
      })
      s.on('rematch', (rematch) => { const { room } = now(); if (room) set({ room: { ...room, rematch } }) })
      s.on('reaction', (say) => { if (useSettings.getState().reactions) set({ said: { by: 'friend', say, at: Date.now() }, news: null }) })
      s.on('move', arrived)
      s.on('end', ({ gameId, result, clock }) => {
        const { game } = now()
        if (game?.id !== gameId) return
        game.restore(clock, result); set({ until: null }); show(); keep()
      })
      s.on('closed', (why) => { const { game } = now(); if (game?.state.result) rest(); else stop(why === 'idle' && !game ? 'gone' : why) })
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
  const key = keyFor(code)
  let answer = key ? await ask('return', { code, key }) : await ask('look', { code })
  if (key && !answer.ok && answer.reason === 'gone' && line === socket && now().code === code) {
    const { game } = now()
    if (game?.state.result) return rest()
    dropKey(code)
    if (game) return stop('ended')
    answer = await ask('look', { code })                           // joining may never have reached the server: the seat is still free
  }
  if (line !== socket || now().code !== code) return               // the player has gone elsewhere meanwhile
  if (!answer.ok) {
    if (answer.reason === 'no-answer') { if (line?.connected) stop('no-answer'); return }
    return stop(TROUBLE[answer.reason] ?? 'no-answer')
  }
  if ('room' in answer) take(answer.room)
  else set({ line: 'on', offer: { limit: answer.limit, side: answer.side } })
}

/* The whole room, as the server sees it. */
function take(room: RoomView) {
  const time = Date.now(), seats: Seats = room.side === 'w' ? { w: 'human', b: 'friend' } : { w: 'friend', b: 'human' }
  const next = room.game && gameFrom({ ...room.game, seats }), { game: was, line } = now()
  const times = { until: room.left === null ? null : time + room.left, cut: null, moved: time - room.still }
  if (!next) { sent = null; return set({ line: 'on', room, offer: null, ...times }) }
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
  set({ line: 'on', room, offer: null, game: same ? was : next, ...times })
  if (same) show()
  if (was && was.id !== next.id) tell(`A new game. You play ${SIDE[room.side]}`)
  else if (line === 'lost' && !next.state.result) tell('You are connected again')
  keep()
  if (again) void send(again)
}
/* The game may be on the board, or behind another page. */
const show = () => { if (usePlay.getState().mode === 'online') usePlay.getState().refresh() }

function arrived(message: MoveMessage) {
  const { game } = now(), time = Date.now(), move = { ...message, sentAt: time }
  if (game?.id === message.gameId && message.ply < game.state.moves.length) return          // known already
  const { mode, submit } = usePlay.getState()
  if (!game || !(mode === 'online' ? submit(move) : game.play(move).ok)) return void greet()
  game.setClock(message.clock ?? null, time); set({ moved: time }); show(); keep()
}

async function send(move: OnlineMove) {
  sent = move
  if (!socket?.connected) return                     // it goes when the line is back
  const answer = await ask('move', move), { game } = now()
  if (sent !== move) return
  if (answer.ok) {
    sent = null
    if (game?.state.moves.length === move.ply + 1) { game.setClock(answer.clock, Date.now()); set({ moved: Date.now() }); show(); keep() }
  } else if (answer.reason === 'moved-elsewhere' || answer.reason === 'gone') stop(answer.reason)
  else {
    if (answer.reason !== 'no-answer') sent = null   // refused: the true position comes back
    if (socket?.connected) void greet()
  }
}
postMoves(({ v, gameId, ply, by, from, to, promotion }) => { void send({ v, gameId, ply, by, from, to, ...(promotion && { promotion }) }) })

/* Whether leaving now loses a game. */
export const inGame = ({ game, trouble }: Online) => !!game && !trouble && !game.state.result && hasBegun(game.state.moves.length)

/* Leaves a room for good, or an invitation that was only looked at. The friend is told at once and does not have to wait. */
export function leave() {
  const { code, room, game } = now()
  if (room && socket?.connected && inGame(now())) { game!.conclude({ kind: 'left', winner: other(room.side) }, Date.now()); keep() }
  if (room && socket?.connected) {
    // the server forgets a message that arrives together with the end of the line, so the line stays until it has answered
    const line = socket
    line.removeAllListeners(); socket = null
    line.timeout(3000).emit('leave', {}, () => { line.disconnect() })
  }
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
  const mine = socket, key = keyFor(code) ?? newKey()
  keepKey(code, key)                                 // before asking: if the answer is lost, this still opens the seat
  const answer = await ask('join', { code, key })
  if (mine !== socket || now().room) return
  if (answer.ok) return take(answer.room)
  if (answer.reason === 'no-answer') { if (mine.connected) await greet(); return }
  dropKey(code); stop(TROUBLE[answer.reason] ?? 'no-answer')
}

/* ---- in the game. Every answer that matters comes back as an event, to both players alike. */
export const resign = () => ask('resign', {})
export const decline = () => ask('decline', {})
export const stopWaiting = () => ask('finish', {})
export const rematch = () => ask('rematch', {})
/* Offers a draw, or accepts the friend's. */
export async function draw() {
  const answer = await ask('draw', {})
  if (!answer.ok && answer.reason === 'not-now') tell('You can offer a draw again after your next move')
  else if (answer.ok && now().room?.draw === 'yours') tell('You offered a draw')
}
export async function react(say: Reaction) { if ((await ask('react', { say })).ok) set({ said: { by: 'you', say, at: Date.now() } }) }
