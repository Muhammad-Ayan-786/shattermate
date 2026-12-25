import type { Kind, Side } from '@/core/types'
import { OUTLINES } from './outlines'

/* The outlines, once for every small board on a page. */
export function Shapes() {
  return <svg aria-hidden className="absolute size-0"><defs>{(Object.keys(OUTLINES) as Kind[]).map((k) => <path key={k} id={`shape-${k}`} d={OUTLINES[k]} fillRule="evenodd" />)}</defs></svg>
}

/* A position as a small flat board. Needs <Shapes /> on the page. */
export function Position({ fen, from = 'w', className = '' }: { fen: string; from?: Side; className?: string }) {
  const all: { kind: Kind; white: boolean; x: number; y: number }[] = []
  fen.split(' ')[0].split('/').forEach((row, y) => {
    let x = 0
    for (const c of row) {
      if (/\d/.test(c)) { x += +c; continue }
      const kind = c.toLowerCase() as Kind
      all.push({ kind, white: c !== kind, x: from === 'w' ? x : 7 - x, y: from === 'w' ? y : 7 - y }); x++
    }
  })
  return (
    <svg viewBox="0 0 256 256" aria-hidden className={className}>
      <rect width="256" height="256" fill="#96907f" />
      <path fill="#57544d" d={Array.from({ length: 32 }, (_, i) => `M${((i % 4) * 2 + (1 - (Math.floor(i / 4) % 2))) * 32} ${Math.floor(i / 4) * 32}h32v32h-32z`).join('')} />
      {all.map(({ kind, white, x, y }, i) => (
        <use key={i} href={`#shape-${kind}`} transform={`translate(${x * 32 + 7} ${y * 32 + 2.5}) scale(1.13)`} {...(white ? { fill: '#fffaf0' } : { fill: '#0b0b0d' })} />
      ))}
    </svg>
  )
}
