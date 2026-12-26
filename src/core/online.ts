import type { GameRecord } from './record'
import type { Clock, Limit, MoveMessage, Refusal, Result, Side } from './types'

/* What a player's page and the server say to each other. Both sides use this file, and nothing else is ever sent. */

/* Goes up when an old page could no longer talk to a new server. */
export const PROTOCOL = 2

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

/* Words only, so nobody can write anything unkind. */
export const REACTIONS = ['Good luck', 'Good move', 'Oops', 'Thinking', 'Thank you', 'Good game'] as const
export type Reaction = (typeof REACTIONS)[number]

const SECOND = 1000, MINUTE = 60 * SECOND
/* How long things may take. The server decides by these, and the page counts down with them. */
export const PATIENCE = {
  away: 60 * SECOND,           // a player whose connection is lost, once both have moved
  beginning: 3 * MINUTE,       // before that: the one who sent the link may still be in another app
  still: 5 * MINUTE,           // no clock runs and the friend does not move: from now on one may stop waiting
  reaction: 3 * SECOND,        // between two reactions
}
/* A game that has not really begun is called off when somebody leaves. Nobody loses it. */
export const hasBegun = (moves: number) => moves >= 2

export type OnlineRefusal = Refusal
  | 'malformed'        // not a message this server knows
  | 'too-many'         // too fast; try again in a moment
  | 'busy'             // the server has no space for another room
  | 'gone'             // no such room, or no such seat
  | 'full'             // two players are already here
  | 'no-friend-yet'    // the game has not begun
  | 'moved-elsewhere'  // the same seat was opened in a newer window
  | 'not-now'          // a draw, a rematch or an end that cannot be asked for at this moment

export type Reply<T = object> = ({ ok: true } & T) | { ok: false; reason: OnlineRefusal }
/* away: the line is lost, and the seat is kept for a while. gone: they left for good. */
export type Presence = 'none' | 'here' | 'away' | 'gone'
export type Asking = 'yours' | 'theirs' | null            // who asked for a draw or a rematch, as the reader sees it
export type Closing = 'called-off' | 'idle' | 'stopped'   // nobody won: left before it began, nobody moved for hours, the server stops

/* Everything a player's page needs to show the room, whenever it arrives. */
export type RoomView = {
  code: string
  side: Side                   // the reader's own
  limit: Limit | null
  friend: Presence
  left: number | null          // milliseconds a friend who is away still has to come back
  still: number                // milliseconds since the last move
  draw: Asking
  rematch: Asking
  game: GameRecord | null      // null until the friend has joined
}
export type Seated = { key: string; room: RoomView }

type Ask<A, T = object> = (ask: A, reply: (r: Reply<T>) => void) => void
type Nothing = Record<string, never>
export type ToServer = {
  create: Ask<{ limit: Limit | null; side: Side | 'any' }, Seated>
  look: Ask<{ code: string }, { limit: Limit | null; side: Side }>        // the free seat, without taking it
  join: Ask<{ code: string; key: string }, Seated>                        // the key is made by the page, so that asking twice is safe
  return: Ask<{ code: string; key: string }, Seated>
  move: Ask<OnlineMove, { clock: Clock | null }>
  resign: Ask<Nothing>
  draw: Ask<Nothing>                     // offers a draw, or accepts the friend's
  decline: Ask<Nothing>
  rematch: Ask<Nothing>                  // asks for one, or accepts the friend's
  react: Ask<{ say: Reaction }>
  finish: Ask<Nothing>                   // stops waiting for a friend who does not move
  leave: Ask<Nothing>
}
export type FromServer = {
  room: (room: RoomView) => void                                             // a game begins: the first, or a rematch
  move: (move: MoveMessage) => void                                          // the friend moved. Its clock is what both have left
  end: (end: { gameId: string; result: Result; clock: Clock | null }) => void  // an end that no move shows
  friend: (presence: Presence, left: number | null) => void
  draw: (asking: Asking | 'declined') => void
  rematch: (asking: Asking) => void
  reaction: (say: Reaction) => void
  closed: (why: Closing) => void                                             // the room was removed
  replaced: () => void                                                       // a newer window has this seat now
}
