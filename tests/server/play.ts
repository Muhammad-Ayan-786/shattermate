import { Chess } from 'chess.js'
import { expect } from 'vitest'
import { gameFrom } from '../../src/core/record'
import type { OnlineMove } from '../../src/core/online'
import type { Promotion, Square } from '../../src/core/types'
import { begin, good, heard } from './connect'

/* Two connections play a game by themselves. Each keeps its own board from what the server sends, as a real page will. */
export async function play(pair: Awaited<ReturnType<Awaited<ReturnType<typeof begin>>['pair']>>, choose: (rules: Chess, ply: number) => { from: string; to: string; promotion?: string } | undefined) {
  const { mine, theirs, white, black } = pair, rules = new Chess()
  const boards = { w: gameFrom((mine.room.side === 'w' ? mine : theirs).room.game)!, b: gameFrom((mine.room.side === 'w' ? theirs : mine).room.game)! }
  for (let ply = 0; ; ply++) {
    const next = rules.isGameOver() ? undefined : choose(rules, ply)
    if (!next) break
    const by = rules.turn(), [me, friend] = by === 'w' ? [white, black] : [black, white]
    const move: OnlineMove = { v: 1, gameId: boards.w.id, ply, by, from: next.from as Square, to: next.to as Square, ...(next.promotion && { promotion: next.promotion as Promotion }) }
    const arrives = heard(friend, 'move')
    good(await me.emitWithAck('move', move))
    rules.move(next)
    expect(boards[by].play({ ...move, sentAt: 0 }).ok && boards[by === 'w' ? 'b' : 'w'].play({ ...(await arrives), sentAt: 0 }).ok).toBe(true)
    expect([boards.w.state.fen, boards.b.state.fen]).toEqual([rules.fen(), rules.fen()])
  }
  return { rules, boards }
}

/* Random games at the same time, each to its end. Split over several files, so that they run side by side. */
export async function playRandom(first: number, count: number) {
  const server = await begin()
  const ends = await Promise.all(Array.from({ length: count }, async (_, n) => {
    const i = first + n
    let seed = i * 7919 + 1
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    const { rules, boards } = await play(await server.pair(i % 2 ? { minutes: 30, add: 0 } : null, i % 3 ? 'w' : 'b'), (r) => { const all = r.moves(), move = r.move(all[Math.floor(random() * all.length)]); r.undo(); return move })
    expect(boards.w.state.result).not.toBeNull()
    expect(rules.isGameOver()).toBe(true)
    return rules.history().length
  }))
  expect(server.rooms.size).toBe(count)
  expect(Math.min(...ends)).toBeGreaterThan(0)
}
