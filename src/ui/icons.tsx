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
export const MovesIcon = line(<path d="M5 6.5h1.500M10 6.500h9M5 12h1.500M10 12h9M5 17.500h1.500M10 17.500h9" />)
export const CloseIcon = line(<path d="m7 7 10 10M17 7 7 17" />)
export const DeleteIcon = line(<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.300 10.5v5.5M13.700 10.5v5.5" />)
export const SayIcon = line(<path d="M4 5.5h16v10.500h-8.500L7.500 19.500V16H4zM8 9.300h8M8 12.300h5" />)
export const StopIcon = line(<path d="M7 7h10v10H7z" />)

/* A taken piece. Glass is a filled ivory shape, obsidian is dark with a gold edge. */
export function PieceIcon({ kind, side, className = 'h-6 w-4' }: { kind: Kind; side: Side; className?: string }) {
  return (
    <svg viewBox="0 -1 16 26" className={`overflow-visible ${className}`} aria-hidden>
      <path d={OUTLINES[kind]} fillRule="evenodd" {...(side === 'w' ? { fill: 'var(--color-ivory)' } : { fill: 'var(--color-obsidian)', stroke: 'var(--color-gold)', strokeWidth: 1.3 })} />
    </svg>
  )
}
