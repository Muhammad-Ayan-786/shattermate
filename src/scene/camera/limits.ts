import { BOARD_HALF } from '../board/size'

/* How a hand-held camera may move. Plain numbers, tested in tests/unit/limits.test.ts. */

const LOW = .62, OVER = 2.05         // lowest eye beside the board, and above the heads of the pieces once it is over them
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/* The lowest the eye may be at a point: it glides up over the edge of the board, so it never goes into it or through a piece. */
export function floorAt(x: number, z: number): number {
  const out = Math.max(Math.abs(x), Math.abs(z)) - BOARD_HALF
  return LOW + (OVER - LOW) * (1 - smooth(-.5, 2.1, out))
}

/* The steepest tilt (0 is straight down) at which an eye this far from what it looks at stays above the floor. */
export function lowestTilt(target: { x: number; y: number; z: number }, distance: number, turn: number, lowest = 1.5): number {
  const above = (tilt: number) => {
    const out = Math.sin(tilt) * distance
    return target.y + Math.cos(tilt) * distance - floorAt(target.x + Math.sin(turn) * out, target.z + Math.cos(turn) * out)
  }
  if (above(lowest) >= 0) return lowest
  let good = .12, bad = lowest
  for (let i = 0; i < 14; i++) { const mid = (good + bad) / 2; if (above(mid) >= 0) good = mid; else bad = mid }
  return good
}

/* How far to swing round the board from one direction to another. Two players who change seats always go round the same way.
   Somebody who has already walked round it takes the short way. */
export function swingFrom(from: number, to: number, seats: boolean): number {
  const full = Math.PI * 2, turn = (((to - from + Math.PI) % full) + full) % full - Math.PI
  return seats && turn < -2.2 ? turn + full : turn
}

/* One notch of a wheel is a small, even step, and a touchpad's many small ones add up to the same. */
export function zoomStep(e: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  const dots = e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 5 : 1)       // ctrl: a pinch on a touchpad
  return Math.exp(Math.max(-110, Math.min(110, dots)) * .00125)
}
