import { describe, expect, it } from 'vitest'
import { floorAt, lowestTilt, swingFrom, zoomStep } from '@/scene/camera/limits'

const eye = (t: { x: number; y: number; z: number }, d: number, turn: number, tilt: number) =>
  ({ x: t.x + Math.sin(turn) * Math.sin(tilt) * d, y: t.y + Math.cos(tilt) * d, z: t.z + Math.cos(turn) * Math.sin(tilt) * d })

describe('a hand-held camera', () => {
  it('never goes into the board or its pieces, from any distance and direction', () => {
    const target = { x: 0, y: -.55, z: .42 }
    for (let d = 3.2; d < 46; d += .7) for (let turn = -Math.PI; turn < Math.PI; turn += .2) {
      const p = eye(target, d, turn, lowestTilt(target, d, turn))
      expect(p.y).toBeGreaterThan(floorAt(p.x, p.z) - .02)
      expect(p.y).toBeGreaterThan(.55)
    }
  })
  it('rises smoothly while it comes closer', () => {
    const target = { x: 0, y: -.55, z: .42 }
    for (let d = 3.2; d < 14; d += .05) expect(Math.abs(lowestTilt(target, d, .3) - lowestTilt(target, d + .05, .3))).toBeLessThan(.06)
  })
  it('goes round the same way when players change seats, and the short way after somebody walked round', () => {
    expect(swingFrom(0, Math.PI, true)).toBeCloseTo(Math.PI); expect(swingFrom(Math.PI, 0, true)).toBeCloseTo(Math.PI)
    expect(swingFrom(.3, Math.PI, true)).toBeCloseTo(Math.PI - .3); expect(swingFrom(-.3, Math.PI, true)).toBeCloseTo(Math.PI + .3)      // the same way round from either side
    expect(swingFrom(2.8, Math.PI, true)).toBeCloseTo(Math.PI - 2.8); expect(swingFrom(-2.8, Math.PI, true)).toBeCloseTo(2.8 - Math.PI)
    expect(swingFrom(0, -2.5, false)).toBeCloseTo(-2.5)
  })
  it('zooms in small steps however hard the wheel is turned', () => {
    expect(zoomStep({ deltaY: 5000, deltaMode: 0, ctrlKey: false })).toBeLessThan(1.16)
    expect(zoomStep({ deltaY: -5000, deltaMode: 0, ctrlKey: false })).toBeGreaterThan(.86)
    expect(zoomStep({ deltaY: 3, deltaMode: 1, ctrlKey: false })).toBeCloseTo(zoomStep({ deltaY: 102, deltaMode: 0, ctrlKey: false }), 5)
  })
})
