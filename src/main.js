import '@fontsource-variable/bodoni-moda'
import '@fontsource-variable/hanken-grotesk'
import './style.css'
import { createScene } from './scene/createScene.js'
import { createGame } from './game/game.js'

const $ = (s) => document.querySelector(s)
const ask = new URLSearchParams(location.search)
const canvas = $('#scene'), dialog = $('#promote'), fresh = $('#new')

/* Opens the promotion choice; resolves to a piece letter, or null if it is dismissed. */
let settle = null, pressed = false
function choosePromotion() {
  dialog.returnValue = ''
  pressed = false
  dialog.showModal()
  return new Promise((resolve) => { settle = resolve })
}
// on touch screens the tap that opened the choice also clicks whatever appears under the finger,
// so only a press that began inside the choice counts (keyboard clicks have detail 0)
dialog.addEventListener('pointerdown', () => { pressed = true })
dialog.addEventListener('click', (e) => {
  if (e.detail && !pressed) return
  if (e.target === dialog) dialog.close('')
  else if (e.target.value) dialog.close(e.target.value)
})
dialog.addEventListener('close', () => { settle?.(dialog.returnValue || null); settle = null; canvas.focus({ preventScroll: true }) })

try {
  const stage = await createScene(canvas, { quality: ask.get('quality') ?? 'medium', view: ask.get('view') ?? 'board', still: ask.has('still') })

  const views = [...document.querySelectorAll('[data-view]')]
  const mark = (name) => views.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)))
  mark(ask.get('view') ?? 'board')
  views.forEach((b) => b.addEventListener('click', () => { stage.setView(b.dataset.view); mark(b.dataset.view) }))

  let last = null
  const game = createGame(stage, {
    choosePromotion,
    onSpeak: (text) => { $('#spoken').textContent = text },
    onChange(s) {
      last = s
      $('#status').textContent = s.text
      document.body.classList.toggle('over', s.over)
      $('#undo').disabled = !s.played
      $('#turn').setAttribute('aria-pressed', String(s.autoTurn))
      calm()
    },
  })

  // starting over loses the game in progress, so it asks for a second press
  let sure = 0
  function calm() { clearTimeout(sure); sure = 0; fresh.textContent = 'New game' }
  fresh.addEventListener('click', () => {
    if (last?.played && !last.over && !sure) {
      fresh.textContent = 'Start over?'
      sure = setTimeout(calm, 3500)
    } else game.reset()
  })
  $('#undo').addEventListener('click', () => game.undo())
  $('#turn').addEventListener('click', () => game.setAutoTurn(!game.state().autoTurn))

  // a tap plays; a drag looks around
  let down = null
  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null })
  canvas.addEventListener('pointercancel', () => { down = null })
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) game.tap(stage.pick(e.clientX, e.clientY))
    down = null
  })
  let looking = 0
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons || looking) return
    looking = requestAnimationFrame(() => { looking = 0; canvas.classList.toggle('hot', game.canTap(stage.pick(e.clientX, e.clientY))) })
  })
  const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
  canvas.addEventListener('keydown', (e) => {
    if (steps[e.key]) game.step(...steps[e.key])
    else if (e.key === 'Enter' || e.key === ' ') game.press()
    else if (e.key === 'Escape') game.cancel()
    else return
    e.preventDefault()
  })

  document.body.classList.add('ready')
  if (import.meta.env.DEV) Object.assign(window, { stage, game })
} catch (error) {
  console.error(error)
  const notice = $('#notice')
  notice.hidden = false
  notice.textContent = 'The 3D board could not start. Check that WebGL 2 is turned on in this browser.'
}
