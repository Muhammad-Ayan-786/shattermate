import { Chess } from 'chess.js'

const SIDE = { w: 'White', b: 'Black' }
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/* A two-player game on one board. The rules come from chess.js; the stage only shows the result.
   onChange(state) runs after every change. choosePromotion(side) resolves to 'q', 'r', 'b', 'n' or null. */
export function createGame(stage, { onChange = () => {}, onSpeak = () => {}, choosePromotion = async () => 'q', turnDelay = 850 } = {}) {
  let chess = new Chess()
  let record = []            // moves played; asking chess.js for its history replays the whole game each time
  let chosen = null, moves = [], cursor = null, asking = 0, autoTurn = true, timer = 0

  function state() {
    const turn = chess.turn(), over = chess.isGameOver()
    let text = `${SIDE[turn]} to move`
    if (chess.isCheckmate()) text = `Checkmate. ${SIDE[turn === 'w' ? 'b' : 'w']} wins`
    else if (chess.isStalemate()) text = 'Draw by stalemate'
    else if (chess.isInsufficientMaterial()) text = 'Draw. Too few pieces to win'
    else if (chess.isThreefoldRepetition()) text = 'Draw. Same position three times'
    else if (chess.isDrawByFiftyMoves()) text = 'Draw by the fifty-move rule'
    else if (chess.isCheck()) text = `Check. ${SIDE[turn]} to move`
    return { turn, over, text, check: chess.isCheck(), played: record.length, history: record.map((m) => m.san), fen: chess.fen(), autoTurn }
  }

  function draw() {
    const marks = [], last = record.at(-1)
    if (last) marks.push(['last', last.from], ['last', last.to])
    if (chess.isCheck()) marks.push(['check', chess.findPiece({ type: 'k', color: chess.turn() })[0]])
    if (chosen) marks.push(['chosen', chosen])
    // a pawn about to promote has four moves to one square: mark it once
    for (const to of new Set(moves.map((m) => m.to))) marks.push([moves.find((m) => m.to === to).captured ? 'take' : 'go', to])
    if (cursor) marks.push(['cursor', cursor])
    stage.markers.show(marks)
  }

  function choose(square) {
    chosen = square
    moves = square ? chess.moves({ square, verbose: true }) : []
    draw()
  }

  function face(delay) {
    clearTimeout(timer)
    if (!autoTurn || chess.isGameOver()) return
    timer = setTimeout(() => stage.turnTo(chess.turn()), delay)
  }

  async function go(to) {
    const options = moves.filter((m) => m.to === to)
    let move = options[0]
    if (options.length > 1) {
      const ask = ++asking
      const kind = await choosePromotion(chess.turn())
      if (ask !== asking) return              // the game moved on while the choice was open
      asking = 0
      if (!kind) return choose(null)
      move = options.find((m) => m.promotion === kind)
    }
    const played = chess.move({ from: move.from, to: move.to, promotion: move.promotion })
    record.push(played)
    stage.play(played)
    choose(null)
    face(turnDelay)
    const s = state()
    onSpeak(`${SIDE[played.color]} ${PIECE[played.piece]} ${played.from} to ${played.to}${played.captured ? `, takes ${PIECE[played.captured]}` : ''}. ${s.text}`)
    onChange(s)
  }

  const mine = (square) => square && chess.get(square)?.color === chess.turn()
  const legal = (square) => moves.some((m) => m.to === square)

  /* What a tap means. Pieces are tall, so a tap may touch one piece while meaning the square behind it. */
  function meaning({ piece, stone }) {
    if (chess.isGameOver()) return null
    if (piece && legal(piece)) return ['go', piece]
    if (piece && piece !== chosen && mine(piece)) return ['choose', piece]
    if (stone && legal(stone)) return ['go', stone]
    if (stone && stone !== chosen && mine(stone)) return ['choose', stone]
    return null
  }

  function tap(hit) {
    if (asking) return
    cursor = null
    const act = meaning(hit)
    if (act?.[0] === 'go') go(act[1])
    else choose(act ? act[1] : null)
  }

  function reset(fen) {
    asking = 0
    clearTimeout(timer)
    chess = fen ? new Chess(fen) : new Chess()
    record = []
    cursor = null
    stage.setPosition(chess.fen())
    choose(null)
    if (autoTurn || !fen) stage.turnTo(chess.turn())
    onChange(state())
  }

  return {
    state, tap, reset,
    canTap: (hit) => !asking && !!meaning(hit),
    undo() {
      asking = 0
      if (!chess.undo()) return
      record.pop()
      stage.takeBack()
      choose(null)
      face(250)
      onSpeak(`Move taken back. ${state().text}`)
      onChange(state())
    },
    setAutoTurn(on) { autoTurn = on; clearTimeout(timer); if (on) face(0); onChange(state()) },
    /* Arrow keys walk a marker over the squares, as seen from the side the camera is on. */
    step(dx, dy) {
      if (asking) return
      const flip = stage.side === 'w' ? 1 : -1
      if (!cursor) cursor = chosen ?? (stage.side === 'w' ? 'e2' : 'e7')
      else {
        const file = Math.min(7, Math.max(0, 'abcdefgh'.indexOf(cursor[0]) + dx * flip))
        const rank = Math.min(8, Math.max(1, +cursor[1] + dy * flip))
        cursor = 'abcdefgh'[file] + rank
      }
      const p = chess.get(cursor)
      onSpeak(`${cursor}, ${p ? `${SIDE[p.color]} ${PIECE[p.type]}` : 'empty'}${legal(cursor) ? ', can move here' : ''}`)
      draw()
    },
    press() {
      if (!cursor || asking) return
      if (legal(cursor)) go(cursor)
      else choose(mine(cursor) && cursor !== chosen ? cursor : null)
    },
    cancel() { if (!asking) { cursor = null; choose(null) } },
  }
}
