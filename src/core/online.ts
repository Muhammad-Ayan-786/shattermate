import type { GameRecord } from './record'
import type { Clock, Limit, MoveMessage, Refusal, Result, Side } from './types'

/* What a player's page and the server say to each other. Both sides use this file, and nothing else is ever sent. */

/* Goes up when an old page could no longer talk to a new server. */
export const PROTOCOL = 1

/* No I, O, 0 or 1: they are easily mistaken for each other. 12 of these 32 make 60 random bits. */
export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE_LENGTH = 12
export const showCode = (code: string) => code.match(/.{1,4}/g)!.join('-')
/* A code as somebody typed it: small letters, spaces and dashes are fine. Null when it cannot be one. */
export function readCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every((c) => LETTERS.includes(c)) ? code : null
}

/* The server puts its own time on every move, so a player does not send one. */
export type OnlineMove = Omit<MoveMessage, 'sentAt' | 'clock'>

export type OnlineRefusal = Refusal
  | 'malformed'        // not a message this server knows
  | 'too-many'         // too fast; try again in a moment
  | 'busy'             // the server has no space for another room
  | 'gone'             // no such room, or no such seat
  | 'full'             // two players are already here
  | 'no-friend-yet'    // the game has not begun
  | 'moved-elsewhere'  // the same seat was opened in a newer window

export type Reply<T = object> = ({ ok: true } & T) | { ok: false; reason: OnlineRefusal }
export type Presence = 'none' | 'here' | 'away'

/* Everything a player's page needs to show the room, whenever it arrives. */
export type RoomView = {
  code: string
  side: Side                   // the reader's own
  limit: Limit | null
  friend: Presence
  game: GameRecord | null      // null until the friend has joined
}
export type Seated = { key: string; room: RoomView }

export type ToServer = {
  create: (ask: { limit: Limit | null; side: Side | 'any' }, reply: (r: Reply<Seated>) => void) => void
  look: (ask: { code: string }, reply: (r: Reply<{ limit: Limit | null; side: Side }>) => void) => void        // the free seat, without taking it
  join: (ask: { code: string }, reply: (r: Reply<Seated>) => void) => void
  return: (ask: { code: string; key: string }, reply: (r: Reply<Seated>) => void) => void
  move: (move: OnlineMove, reply: (r: Reply<{ clock: Clock | null }>) => void) => void
  leave: (ask: object, reply: (r: Reply) => void) => void
}
export type FromServer = {
  room: (room: RoomView) => void                                             // the friend joined: the game begins
  move: (move: MoveMessage) => void                                          // the friend moved. Its clock is what both have left
  end: (end: { gameId: string; result: Result; clock: Clock | null }) => void  // an end that no move shows
  friend: (presence: Presence) => void
  closed: () => void                                                         // the room was removed
  replaced: () => void                                                       // a newer window has this seat now
}
