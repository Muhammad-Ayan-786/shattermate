import { expect, it } from 'vitest'
import { Game } from '@/core/game'
import { gameFrom, recordOf } from '@/core/record'
import { soloSide } from '@/core/seats'
import type { Result, Seats, Square } from '@/core/types'
import { describe, describeEnd, describeGame, nameOf } from '@/core/words'

/* A game with a friend at another screen. */
const seats: Seats = { w: 'friend', b: 'human' }
const play = (game: Game, by: 'w' | 'b', from: Square, to: Square, sentAt = 0) => game.play({ v: 1, gameId: game.id, ply: game.state.moves.length, by, from, to, sentAt })

it('names the friend, and can be kept and read again', () => {
  const game = new Game('g', undefined, null, seats)
  expect([soloSide(seats), nameOf(game.state, 'w'), nameOf(game.state, 'b')]).toEqual(['b', 'Friend', 'You'])
  for (const [by, from, to] of [['w', 'f2', 'f3'], ['b', 'e7', 'e5'], ['w', 'g2', 'g4'], ['b', 'd8', 'h4']] as const) play(game, by, from, to)
  expect(describeEnd(game.state)).toEqual(['Checkmate', 'You win in 2 moves'])
  expect(describeGame(game.state)).toEqual(['Friend, online', 'You won by checkmate'])
  expect(gameFrom(recordOf(game.state, 0))!.state).toEqual(game.state)
})
it('says plainly how a friend won or lost', () => {
  const ended = (winner: 'w' | 'b', kind: 'time' | 'resigned') => { const g = new Game('g', undefined, { minutes: 5, add: 0 }, seats); play(g, 'w', 'e2', 'e4'); g.restore(null, { kind, winner }); return g.state }
  expect(describeEnd(ended('w', 'time'))).toEqual(['Time', 'Your friend wins. You ran out of time'])
  expect(describeEnd(ended('b', 'resigned'))).toEqual(['You win', 'Your friend resigned after 1 move'])
  expect(describe(ended('b', 'time'))).toBe('Your friend ran out of time. You win')
})
it('says plainly who left, and what was agreed', () => {
  const ended = (result: Result) => { const g = new Game('g', undefined, null, seats); play(g, 'w', 'e2', 'e4'); play(g, 'b', 'e7', 'e5'); g.conclude(result, 0); return g.state }
  const won = ended({ kind: 'left', winner: 'b' }), lost = ended({ kind: 'left', winner: 'w' }), drawn = ended({ kind: 'draw', reason: 'agreed' })
  expect([won, lost, drawn].map(describeEnd)).toEqual([['Your friend left', 'You win after 1 move'], ['You were away', 'Your friend wins. You were gone too long'], ['Draw', 'You both agreed']])
  expect([won, lost, drawn].map((s) => describeGame(s)[1])).toEqual(['You won, your friend left', 'You lost, you left', 'Draw'])
  for (const state of [won, lost, drawn]) expect(gameFrom(recordOf(state, 0))!.state.result).toEqual(state.result)
})
it('leaves it to the server to say when the time is up', () => {
  const game = new Game('g', undefined, { minutes: 1, add: 0 }, seats)
  game.keepsTime = false; game.run(true, 0)
  play(game, 'w', 'e2', 'e4', 0)
  expect(game.checkTime(70_000)).toBe(false)
  expect(play(game, 'b', 'e7', 'e5', 70_000).ok).toBe(true)              // its own clock is only a guess
  game.setClock({ w: 60_000, b: 1500 }, 71_000)
  expect(game.state).toMatchObject({ clock: { w: 60_000, b: 1500 }, since: 71_000, result: null })
})
