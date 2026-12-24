/* Writes src/data/puzzles.json: 735 daily puzzles (105 weeks) from the CC0 Lichess collection, easy on Monday and hard on Sunday.
   The file comes in blocks, each with its size in front. Only the first is read (about 9 MB of 311). It is in no particular order, so that is a fair sample.
     node tools/build_puzzles.mjs */
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { createZstdDecompress } from 'node:zlib'
import { Chess } from 'chess.js'

const SOURCE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst', WEEKS = 105
// Monday to Sunday: rating from, to, and how many moves the player has to find
const DAYS = [[700, 950, 1, 2], [950, 1150, 2, 2], [1150, 1350, 2, 3], [1350, 1500, 2, 3], [1500, 1700, 2, 4], [1700, 1900, 3, 4], [1900, 2200, 3, 5]]

async function part(from, to) {
  const reply = await fetch(SOURCE, { headers: { Range: `bytes=${from}-${to}` } })
  if (reply.status !== 206) throw new Error(`The server sent ${reply.status} instead of a part of the file`)
  return Buffer.from(await reply.arrayBuffer())
}
const front = await part(0, 11)
if (front.readUInt32LE(0) !== 0x184d2a50) throw new Error('The file is packed in a new way')
const open = Readable.from([await part(12, 11 + front.readUInt32LE(8))]).pipe(createZstdDecompress()), pools = DAYS.map(() => [])
let seen = 0
for await (const line of createInterface({ input: open })) {
  const [id, fen, moves, rating, spread, liked, plays, themes] = line.split(',')
  if (!themes || !(+plays >= 1000) || +spread > 90 || +liked < 95) continue
  seen++
  const finds = moves.split(' ').length / 2
  DAYS.forEach(([low, high, least, most], day) => { if (+rating >= low && +rating < high && finds >= least && finds <= most) pools[day].push({ id, fen, moves, rating: +rating, liked: +liked, themes }) })
}
let seed = 20261225
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const picked = pools.map((pool, day) => {
  const list = pool.map((p) => [chance() - p.liked / 100, p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p), out = [], often = {}
  for (const p of list) {
    if (out.length === WEEKS) break
    const kind = p.themes.split(' ').find((t) => /fork|pin|skewer|sacrifice|mateIn|discovered|deflection|attraction|hanging|trapped|promotion|quiet|endgame/i.test(t)) ?? 'other'
    if ((often[kind] ?? 0) >= WEEKS / 4 || !plays(p)) continue            // a mixture, not a hundred forks
    often[kind] = (often[kind] ?? 0) + 1; out.push(p)
  }
  if (out.length < WEEKS) throw new Error(`Only ${out.length} puzzles for day ${day}`)
  return out
})
/* Day 0 is Thursday 1 January 1970, so entry i belongs to weekday (i + 3) % 7. */
const all = Array.from({ length: WEEKS * 7 }, (_, i) => { const { id, fen, moves, rating } = picked[(i + 3) % 7][Math.floor(i / 7)]; return { id, fen, moves, rating } })
writeFileSync(new URL('../src/data/puzzles.json', import.meta.url), `[\n${all.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`)
console.log(`${seen} good puzzles read, ${all.length} written, ${new Set(all.map((p) => p.id)).size} different`)

function plays({ fen, moves }) {
  try { const c = new Chess(fen); for (const m of moves.split(' ')) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }); return true } catch { return false }
}
