import { useEffect } from 'react'
import type * as THREE from 'three'
import { useSettings, type Grade } from '@/stores/settings'
import { useView } from '@/stores/view'
import { thisDevice } from './device'
import { judge } from './judge'

/* Auto quality. It watches the real frame rate, once a second, and how long the graphics card works on a frame where the
   browser tells. Going down happens at once. Going up to High needs a new canvas, so that waits for the next visit. */

export function useAuto() {
  const auto = useSettings((s) => s.quality === 'auto')
  useEffect(() => {
    if (!auto) return
    const device = thisDevice()
    let fps: number[] = [], skip = 2, top: Grade = device === 'phone' ? 'low' : useSettings.getState().top
    return useView.subscribe((now, was) => {
      if (now.level !== was.level || now.veiled || !now.ready) { fps = []; skip = 2 }
      if (now.speed === was.speed || !now.speed || document.hidden || skip-- > 0) return
      skip = 0; fps = [...fps, now.speed.fps].slice(-3)
      const { level } = now, next = judge({ level, fps, work: now.speed.work, device, top })
      if (next === level) return
      const { set } = useSettings.getState()
      if (next === 'high') { top = 'medium'; set({ auto: 'high' }); return }       // from the next visit
      if (level === 'high') set({ top: 'medium' })
      if (next === 'lite' || (next === 'low' && level !== 'lite') || level === 'high') top = next
      set({ auto: next }); useView.setState({ level: next })
    })
  }, [auto])
}

/* Asks the graphics card how long it worked on a frame, once in a while. Chrome and Edge can tell; elsewhere it stays unknown. */
export class Stopwatch {
  work: number | null = null
  private gl: WebGL2RenderingContext
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  private query: WebGLQuery | null = null
  private open = false
  private wait = 0

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }

  start() {
    const { gl, ext, query } = this
    if (!ext) return
    if (query) {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; this.work = this.work === null ? ms : this.work * .7 + ms * .3 }
      gl.deleteQuery(query); this.query = null; this.wait = 12
    }
    if (this.wait-- > 0) return
    this.query = gl.createQuery()
    if (!this.query) return
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query); this.open = true
  }

  stop() { if (this.open && this.ext) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false } }
}
