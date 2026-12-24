import * as THREE from 'three'
import { toPlace } from './squares.js'

const GOLD = '#c6a15b', IVORY = '#ede6d6', EMBER = '#e0702f'

/* Thin gold marks lying on the stone: the chosen piece, where it may go, and the last move. */
export function buildMarkers() {
  const group = new THREE.Group()
  group.name = 'markers'
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)

  const kind = (draw, order, opacity = 1) => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    draw(c.getContext('2d'))
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    return { order, material: new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, toneMapped: false }) }
  }
  // each line has a dark edge, so gold still shows on ivory
  const line = (g, color, width, path) => {
    for (const [style, w] of [['rgba(11,11,13,.8)', width + 7], [color, width]]) {
      g.strokeStyle = style; g.lineWidth = w; g.beginPath(); path(g); g.stroke()
    }
  }
  const frame = (inset) => (g) => g.rect(inset, inset, 256 - inset * 2, 256 - inset * 2)
  const ring = (r) => (g) => g.arc(128, 128, r, 0, Math.PI * 2)
  const glow = (g, color) => {
    const r = g.createRadialGradient(128, 128, 60, 128, 128, 126)
    r.addColorStop(0, color); r.addColorStop(1, 'rgba(224,112,47,0)')
    g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  }
  const kinds = {
    last: kind((g) => line(g, GOLD, 4, frame(12)), 3, 0.6),
    check: kind((g) => { glow(g, EMBER); line(g, EMBER, 6, frame(12)) }, 4),
    chosen: kind((g) => { g.fillStyle = 'rgba(198,161,91,.26)'; g.fillRect(12, 12, 232, 232); line(g, GOLD, 9, frame(12)) }, 5),
    go: kind((g) => { g.fillStyle = GOLD; g.beginPath(); g.arc(128, 128, 25, 0, 7); g.fill(); line(g, GOLD, 7, ring(44)) }, 5),
    take: kind((g) => { line(g, GOLD, 9, ring(112)); line(g, GOLD, 9, frame(12)) }, 5),
    cursor: kind((g) => { g.setLineDash([54, 178]); g.lineDashOffset = 27; line(g, IVORY, 13, frame(24)) }, 6),
  }
  const pool = []

  return {
    group,
    /* marks: [['chosen', 'e2'], ['go', 'e4'], ...] */
    show(marks) {
      marks.forEach(([name, square], i) => {
        const mark = pool[i] ?? (pool[i] = new THREE.Mesh(plane, kinds.go.material))
        if (!mark.parent) group.add(mark)
        const { x, z } = toPlace(square), { material, order } = kinds[name]
        mark.material = material
        mark.renderOrder = order
        mark.position.set(x, 0.003 + order * 0.0004, z)
        mark.visible = true
      })
      for (let i = marks.length; i < pool.length; i++) pool[i].visible = false
    },
  }
}
