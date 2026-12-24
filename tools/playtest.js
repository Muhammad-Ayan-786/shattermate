/* Plays random games through the real controls and compares the 3D board with the rules after every move.
   With the dev server running, paste into the browser console:
     (await import('/tools/playtest.js')).run(200)   */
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

export async function run(games = 100, seed = 11, start, seconds = 40) {
  const { stage, game } = window, P = stage.parts.pieces, dialog = document.querySelector('#promote')
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (list) => list[(rnd() * list.length) | 0]
  const settle = () => { for (let i = 0; i < 80 && P.busy; i++) P.update(0.05) }
  // where the pieces really stand on screen, not only in the record
  const seen = (fen) => {
    const want = wanted(fen), shown = P.group.children.filter((g) => g.visible && g.children[0].visible)
    if (shown.length !== Object.keys(want).length) return `${shown.length} pieces shown`
    for (const [square, c] of Object.entries(want)) {
      const p = P.pieceAt(square), x = square.charCodeAt(0) - 100.5, z = 4.5 - square[1]
      if (!shown.includes(p.root) || p.mesh.position.y || Math.hypot(p.root.position.x - x, p.root.position.z - z) > 1e-6) return `${c} is not on ${square}`
    }
    return null
  }
  const out = { games: 0, moves: 0, undos: 0, castles: 0, enPassant: 0, promotions: 0, refused: 0, ends: {}, problem: null }
  const check = (rules, after) => {
    let bad = game.state().fen !== rules.fen() ? 'rules differ' : same(P.layout(), wanted(rules.fen())) ? null : 'record differs'
    if (!bad && !P.busy) bad = seen(rules.fen())
    if (bad) out.problem = `${bad} after ${after}: ${rules.fen()}`
    return !bad
  }
  const until = performance.now() + seconds * 1000
  stage.renderer.setAnimationLoop(null)      // nothing to draw while testing
  game.setAutoTurn(false)
  for (; out.games < games && !out.problem && performance.now() < until; out.games++) {
    game.reset(start)
    const rules = new Chess(start)
    for (let n = 0; n < 500 && !out.problem; n++) {
      const s = game.state()
      if (s.over !== rules.isGameOver()) { out.problem = `game over differs: ${rules.fen()}`; break }
      if (s.over) { out.ends[s.text] = (out.ends[s.text] ?? 0) + 1; break }
      const all = rules.moves({ verbose: true })
      const rare = all.filter((m) => m.promotion || m.isEnPassant() || m.isKingsideCastle() || m.isQueensideCastle())
      const m = rare.length && rnd() < 0.6 ? pick(rare) : pick(all)
      if (rnd() < 0.1) {                      // a tap that is not allowed must change nothing
        const no = 'abcdefgh'[(rnd() * 8) | 0] + (1 + ((rnd() * 8) | 0))
        if (!all.some((a) => a.from === m.from && a.to === no) && rules.get(no)?.color !== rules.turn()) {
          game.tap({ piece: m.from }); game.tap({ stone: no }); out.refused++
          if (!check(rules, `refused ${m.from}-${no}`)) break
        }
      }
      game.tap({ piece: m.from })
      game.tap({ piece: rules.get(m.to) ? m.to : null, stone: m.to })
      if (m.promotion) {
        if (!dialog.open) { out.problem = 'no promotion choice'; break }
        dialog.querySelector(`[value=${m.promotion}]`).click()
        // the browser reports the closed choice a moment later; a second is far more than it needs
        const before = game.state().played, asked = performance.now()
        while (game.state().played === before && performance.now() - asked < 1000) await new Promise((r) => setTimeout(r, 1))
        out.promotions++
      }
      rules.move(m)
      out.moves++
      if (m.isEnPassant()) out.enPassant++
      if (m.isKingsideCastle() || m.isQueensideCastle()) out.castles++
      if (rnd() < 0.7) settle(); else P.update(0.05)
      if (!check(rules, m.san)) break
      if (rnd() < (rare.includes(m) ? 0.4 : 0.1)) {
        game.undo(); rules.undo(); out.undos++
        if (rnd() < 0.5) settle()
        if (!check(rules, `taking back ${m.san}`)) break
      }
    }
    await new Promise((r) => setTimeout(r, 0))
  }
  settle()
  stage.renderer.setAnimationLoop(stage.frame)
  if (!out.problem) { game.reset(); game.setAutoTurn(true) }
  return out
}
