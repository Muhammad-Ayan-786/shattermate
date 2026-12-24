import type { ReactNode } from 'react'
import type { Kind, Side } from '@/core/types'
import { OUTLINES } from './outlines'

const line = (inside: ReactNode) => () => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{inside}</svg>
)
export const CameraIcon = line(<><path d="M3 7.5h4.2L9 5h6l1.8 2.5H21v11.5H3z" /><circle cx="12" cy="13" r="3.6" /></>)
export const SoundIcon = line(<><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11" /></>)
export const MenuIcon = line(<path d="M4 7h16M4 12h16M4 17h16" />)
export const BackIcon = line(<path d="M19 12H5M11 18l-6-6 6-6" />)
export const UndoIcon = line(<path d="M8.5 5 4 9.5 8.5 14M4.5 9.5h9a5.5 5.5 0 0 1 0 11H9" />)
export const PlayIcon = line(<path d="M8 5.5v13l10.5-6.5z" />)
export const PauseIcon = line(<path d="M8.5 6v12M15.5 6v12" />)
export const NextIcon = line(<path d="m9.5 6 6 6-6 6" />)
export const PreviousIcon = line(<path d="m14.5 6-6 6 6 6" />)
export const LastIcon = line(<path d="m7 6 6 6-6 6M17 6v12" />)
export const FirstIcon = line(<path d="m17 6-6 6 6 6M7 6v12" />)
export const StopIcon = line(<path d="M7 7h10v10H7z" />)

/* A taken piece. Glass is a filled ivory shape, obsidian is dark with a gold edge. */
export function PieceIcon({ kind, side }: { kind: Kind; side: Side }) {
  return (
    <svg viewBox="0 -1 16 26" className="h-6 w-4 overflow-visible" aria-hidden>
      <path d={OUTLINES[kind]} fillRule="evenodd" {...(side === 'w' ? { fill: 'var(--color-ivory)' } : { fill: 'var(--color-obsidian)', stroke: 'var(--color-gold)', strokeWidth: 1.3 })} />
    </svg>
  )
}
