import { useView } from '@/stores/view'

const LATEST = 2600         // never wait longer than this for the pieces

/* Resolves `breath` milliseconds after the pieces have come to rest with `moves` moves shown. */
export function shown(moves: number, breath: number, signal: AbortSignal) {
  return new Promise<void>((done) => {
    let timer = 0
    const rested = () => { if (!timer && useView.getState().settled === moves) { off(); timer = window.setTimeout(done, breath) } }
    const off = useView.subscribe(rested), latest = setTimeout(done, Math.max(LATEST, breath + 1500))
    signal.addEventListener('abort', () => { off(); clearTimeout(timer); clearTimeout(latest); done() }, { once: true })
    rested()
  })
}
