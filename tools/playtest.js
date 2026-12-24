/* Plays random games through the real controls and compares the 3D board with the rules after every move.
   With the dev server running, paste into the browser console:
     (await import('/tools/playtest.js')).run()   */
import { Chess } from 'chess.js'

const wanted = (fen) => {
  const out = {}
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let file = 0
    for (const c of row) if (/\d/.test(c)) file += +c; else out['abcdefgh'[file++] + (8 - r)] = c
  })
  return out
}
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k])

export async function run(seconds = 40, seed = 11, start) {
  const { set, play } = window.skygambit, now = () => play.getState()
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (list) => list[(rnd() * list.length) | 0]
  const settle = () => { for (let i = 0; i < 80 && set.busy; i++) set.update(0.05) }
  // where the pieces really stand on screen, not only in the record
  const seen = (fen) => {
    const want = wanted(fen), shown = [...set.white.children, ...set.black.children].filter((m) => m.userData.piece)       // not the flying chunks
    if (shown.length !== Object.keys(want).length) return `${shown.length} pieces shown`
    for (const [square, c] of Object.entries(want)) {
      const { mesh, kind, white } = set.at.get(square), { x, y, z } = mesh.position
      if (!shown.includes(mesh) || (white ? kind.toUpperCase() : kind) !== c || y > 0.001 || mesh.scale.x !== 1 || mesh.material !== mesh.userData.look || Math.hypot(x - square.charCodeAt(0) + 100.5, z - 4.5 + +square[1]) > 1e-6) return `${c} is not on ${square}`
    }
    return null
  }
  const out = { games: 0, moves: 0, captures: 0, castles: 0, enPassant: 0, promotions: 0, cancelled: 0, refused: 0, ends: {}, problem: null }
  const check = (rules, after) => {
    let bad = now().state.fen !== rules.fen() ? 'rules differ' : same(set.layout(), wanted(rules.fen())) ? null : 'record differs'
    if (!bad && !set.busy) bad = seen(rules.fen())
    if (bad) out.problem = `${bad} after ${after}: ${rules.fen()}`
    return !bad
  }
  const until = performance.now() + seconds * 1000
  const played = []
  for (; !out.problem && performance.now() < until; out.games++) {
    now().start(start)
    played.push(now().state.id)
    const rules = new Chess(start)
    for (let n = 0; n < 500 && !out.problem; n++) {
      const { result } = now().state
      if (!!result !== rules.isGameOver()) { out.problem = `game over differs: ${rules.fen()}`; break }
      if (result) { const name = result.reason ?? result.kind; out.ends[name] = (out.ends[name] ?? 0) + 1; break }
      const all = rules.moves({ verbose: true })
      const rare = all.filter((m) => m.promotion || m.isEnPassant() || m.isKingsideCastle() || m.isQueensideCastle())
      const m = rare.length && rnd() < 0.6 ? pick(rare) : pick(all)
      if (rnd() < 0.1) {                      // a tap that is not allowed must change nothing
        const no = 'abcdefgh'[(rnd() * 8) | 0] + (1 + ((rnd() * 8) | 0))
        if (!all.some((a) => a.from === m.from && a.to === no) && rules.get(no)?.color !== rules.turn()) {
          now().tap({ pieces: [m.from], stone: null }); now().tap({ pieces: [], stone: no }); out.refused++
          if (!check(rules, `refused ${m.from}-${no}`)) break
        }
      }
      now().tap({ pieces: [m.from], stone: m.from })
      const offered = now().options.map((o) => o.to).sort().join(), legal = [...new Set(all.filter((a) => a.from === m.from).map((a) => a.to))].sort().join()
      if (offered !== legal) { out.problem = `marks ${offered} but legal ${legal}: ${rules.fen()}`; break }
      const go = () => now().tap({ pieces: rules.get(m.to) ? [m.to] : [], stone: m.to })
      go()
      if (m.promotion) {
        if (!now().promoting) { out.problem = 'no promotion choice'; break }
        if (rnd() < 0.3) { now().promote(null); out.cancelled++; if (!check(rules, 'cancelled promotion')) break; now().tap({ pieces: [m.from], stone: null }); go() }
        now().promote(m.promotion); out.promotions++
      }
      rules.move(m)
      out.moves++
      if (m.captured) out.captures++
      if (m.isEnPassant()) out.enPassant++
      if (m.isKingsideCastle() || m.isQueensideCastle()) out.castles++
      const how = rnd()
      if (how < 0.6) settle(); else if (how < 0.75) { set.update(0.05); set.skip() } else set.update(0.05 + rnd() * 0.9)      // often the next move comes before the last has landed
      if (!check(rules, m.san)) break
    }
    if (out.games % 4 === 0) await new Promise((r) => setTimeout(r, 0))
  }
  settle()
  if (!out.problem) {
    now().start()
    const { dropGame } = await import('/src/storage/history.ts')       // random games are not the player's: keep them out of History
    await Promise.all(played.map(dropGame))
  }
  return out
}
