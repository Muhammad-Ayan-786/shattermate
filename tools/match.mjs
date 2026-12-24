/* Plays the computer's levels against each other, to check that they really differ.
     node tools/match.mjs hard medium 20 [seconds]
   A side can be easy, medium, hard, a number (the engine held to that Elo, 1320 to 3190),
   or "beginner": it takes what looks free, avoids putting pieces where they are taken, sees mate in one, and otherwise moves at random. */
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { LEVELS, pickMove, readLine } from '../src/engine/levels.ts'

// TRY='{"easy":{"spread":200}}' in the environment tries other numbers without changing the game
for (const [level, change] of Object.entries(JSON.parse(process.env.TRY ?? '{}'))) Object.assign(LEVELS[level], change)
const [one, two, games = 10, seconds = 50] = process.argv.slice(2)
// outside the project, where Node reads the engine as the older kind of script it is
const home = mkdtempSync(join(tmpdir(), 'skygambit-'))
cpSync(fileURLToPath(new URL('../public/engine', import.meta.url)), home, { recursive: true })
const WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function engine() {
  const e = spawn(process.execPath, [join(home, 'stockfish-19-lite-single.js')]), waiting = []
  let rest = ''
  e.stdout.on('data', (d) => { const all = (rest + d).split('\n'); rest = all.pop(); for (const l of all) waiting[0]?.(l.trim()) })
  const say = (s) => e.stdin.write(s + '\n')
  const until = (word, each = () => {}) => new Promise((done) => waiting.push((l) => { each(l); if (l.startsWith(word)) { waiting.shift(); done(l) } }))
  return { say, until, end: () => e.kill() }
}
function player(name) {
  if (name === 'beginner') return { move: beginner, end() {} }
  const e = engine(), plan = LEVELS[name] ?? { options: [['UCI_LimitStrength', 'true'], ['UCI_Elo', +name]], go: 'nodes 20000' }
  for (const [k, v] of plan.options) e.say(`setoption name ${k} value ${v}`)
  return {
    async move(chess, moves) {
      const lines = new Map(), done = e.until('bestmove', (l) => readLine(l, lines))
      e.say(`position startpos moves ${moves.join(' ')}`); e.say(`go ${plan.go}`)
      const best = (await done).split(' ')[1]
      return LEVELS[name] ? pickMove(name, [...lines.values()], best) : best
    },
    end: e.end,
  }
}
function beginner(chess) {
  const scored = chess.moves({ verbose: true }).map((m) => {
    chess.move(m)
    let s = Math.random() * 1.5 + (m.captured ? WORTH[m.captured] : 0) + (m.promotion === 'q' ? 8 : 0)
    if (chess.isCheckmate()) s = 99
    else if (Math.random() < .75 && chess.attackers(m.to, chess.turn()).length) s -= WORTH[m.piece]      // looks at the square it moves to, most of the time
    chess.undo()
    return [s, m.lan]
  })
  return scored.sort((a, b) => b[0] - a[0])[0][1]
}

const score = { win: 0, draw: 0, loss: 0 }, length = [], stop = Date.now() + seconds * 1000
let next = 0
async function table() {
  const a = player(one), b = player(two)
  while (next < +games && Date.now() < stop) {
    const white = next++ % 2 === 0, chess = new Chess(), moves = []
    while (!chess.isGameOver() && moves.length < 300 && Date.now() < stop + 5000) {
      const lan = await ((chess.turn() === 'w') === white ? a : b).move(chess, moves)
      chess.move(lan); moves.push(lan)
    }
    if (!chess.isGameOver() && moves.length < 300) break
    length.push(moves.length / 2)
    if (chess.isCheckmate()) score[(chess.turn() === 'b') === white ? 'win' : 'loss']++
    else score.draw++
  }
  a.end(); b.end()
}
await Promise.all([table(), table()])
const n = score.win + score.draw + score.loss
console.log(`${one} against ${two}: ${score.win} won, ${score.draw} drawn, ${score.loss} lost (${n ? Math.round((score.win + score.draw / 2) / n * 100) : '-'}% of the points), about ${Math.round(length.reduce((a, b) => a + b, 0) / n)} moves a game`)
for (let i = 0; i < 20; i++) try { rmSync(home, { recursive: true }); break } catch { await new Promise((r) => setTimeout(r, 100)) }
