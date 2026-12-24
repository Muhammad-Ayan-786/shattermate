import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { usePlay, type Touch } from '@/stores/game'
import { squareAt } from '../squares'
import type { PieceSet } from './PieceSet'

/* A tap plays; a drag looks around. */
export function useBoardInput(set: PieceSet) {
  const dom = useThree((s) => s.gl.domElement), camera = useThree((s) => s.camera)
  useEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), spot = new THREE.Vector3(), stone = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const under = (e: PointerEvent): Touch => {
      const r = dom.getBoundingClientRect()
      ray.setFromCamera(ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      const hit = ray.ray.intersectPlane(stone, spot)
      return { pieces: set.pick(ray), stone: hit && squareAt(hit.x, hit.z) }
    }
    let start: { x: number; y: number; id: number } | null = null, looking = 0
    const down = (e: PointerEvent) => { start = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null }   // a second finger means zoom, not a tap
    const up = (e: PointerEvent) => {
      if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) {
        if (set.capturing) set.skip()          // a click ends the show, and still counts as a tap
        usePlay.getState().tap(under(e))
      }
      start = null
    }
    const key = (e: KeyboardEvent) => { if (set.capturing && ['Enter', ' ', 'Escape'].includes(e.key)) set.skip() }
    const drop = () => { start = null }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons || looking) return
      looking = requestAnimationFrame(() => { looking = 0; dom.style.cursor = usePlay.getState().canTap(under(e)) ? 'pointer' : 'grab' })
    }
    addEventListener('keydown', key, true)
    dom.addEventListener('pointerdown', down); dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', drop); dom.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(looking)
      removeEventListener('keydown', key, true)
      dom.removeEventListener('pointerdown', down); dom.removeEventListener('pointerup', up); dom.removeEventListener('pointercancel', drop); dom.removeEventListener('pointermove', move)
    }
  }, [dom, camera, set])
}
