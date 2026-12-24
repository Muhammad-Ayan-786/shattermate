import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const FONT = '"Bodoni Moda Variable", serif', CELL = 128, AT = 4.266

/* Letters and numbers cut into the frame and softly lit. Each player reads them the right way up. */
export function Coordinates() {
  const [font, setFont] = useState(false)
  useEffect(() => {
    let live = true
    document.fonts.load(`500 90px ${FONT}`, 'abcdefgh12345678').catch(() => {}).then(() => { if (live) setFont(true) })
    return () => { live = false }
  }, [])
  const parts = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = CELL * 8; c.height = CELL * 2
    const g = c.getContext('2d')!
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'
    g.font = `500 88px ${FONT}`
    for (let i = 0; i < 8; i++) for (const [row, text] of ['abcdefgh'[i], '12345678'[i]].entries()) {
      const x = (i + .5) * CELL, y = (row + .5) * CELL + (row ? 30 : 24)
      g.shadowColor = '#fff'; g.shadowBlur = 14; g.globalAlpha = .28; g.fillText(text, x, y)
      g.shadowBlur = 0; g.globalAlpha = 1; g.fillText(text, x, y)
    }
    const map = new THREE.CanvasTexture(c)
    map.anisotropy = 8
    const tiles: THREE.BufferGeometry[] = []
    const tile = (col: number, row: number, x: number, z: number, black: boolean) => {
      const p = new THREE.PlaneGeometry(.40, .40), uv = p.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / 8, 1 - (row + 1 - uv.getY(i)) / 2)
      p.rotateX(-Math.PI / 2)
      if (black) p.rotateY(Math.PI)
      tiles.push(p.translate(x, .003, z))
    }
    for (let i = 0; i < 8; i++) {
      tile(i, 0, i - 3.5, AT, false); tile(i, 0, i - 3.5, -AT, true)
      tile(i, 1, -AT, 3.5 - i, false); tile(i, 1, AT, 3.5 - i, true)
    }
    const material = new THREE.MeshBasicMaterial({
      alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      color: new THREE.Color('#e2a951'),
    })
    return { shape: mergeGeometries(tiles), material }
  }, [font])
  return <mesh geometry={parts.shape} material={parts.material} renderOrder={1} name="coordinates" />
}
