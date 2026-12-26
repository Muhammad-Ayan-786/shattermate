import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { begin } from './connect'
import { play } from './play'

it('a whole famous game with castling, captures and mate', async () => {
  // Morphy against the Duke of Brunswick and Count Isouard, Paris 1858
  const sans = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ')
  const { boards } = await play(await (await begin()).pair(), (rules, ply) => sans[ply] ? new Chess(rules.fen()).move(sans[ply]) : undefined)
  for (const b of Object.values(boards)) expect(b.state.result).toEqual({ kind: 'checkmate', winner: 'w' })
}, 15_000)

it('en passant and a promotion that takes', async () => {
  const sans = 'e4 a6 e5 d5 exd6 a5 dxc7 a4 cxb8=N Rxb8'.split(' ')
  const { rules } = await play(await (await begin()).pair(null, 'b'), (r, ply) => sans[ply] ? new Chess(r.fen()).move(sans[ply]) : undefined)
  expect(rules.history()).toEqual(sans)
})
