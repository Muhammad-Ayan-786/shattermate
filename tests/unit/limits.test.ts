import { describe, expect, it } from 'vitest'
import { floorAt, lowestTilt, turnLimits, zoomStep } from '@/scene/camera/limits'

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
  it('stays on the player’s own half, sides included', () => {
    const [from, to] = turnLimits('w')
    expect(from).toBeLessThan(-1.5); expect(to).toBeGreaterThan(1.5); expect(to).toBeLessThan(Math.PI / 2)
    const [b0, b1] = turnLimits('b')
    expect(b0).toBeGreaterThan(Math.PI / 2); expect(b1).toBeLessThan(-Math.PI / 2)
  })
  it('zooms in small steps however hard the wheel is turned', () => {
    expect(zoomStep({ deltaY: 5000, deltaMode: 0, ctrlKey: false })).toBeLessThan(1.16)
    expect(zoomStep({ deltaY: -5000, deltaMode: 0, ctrlKey: false })).toBeGreaterThan(.86)
    expect(zoomStep({ deltaY: 3, deltaMode: 1, ctrlKey: false })).toBeCloseTo(zoomStep({ deltaY: 102, deltaMode: 0, ctrlKey: false }), 5)
  })
})
