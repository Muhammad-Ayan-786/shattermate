import type { ButtonHTMLAttributes } from 'react'

/* A plain text control laid over the scenery. A thin gold line marks the one in use. */
export function Pick({ on, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) {
  return (
    <button
      type="button" aria-pressed={on} {...rest}
      className={`lifted pointer-events-auto min-h-11 border-b transition-colors ${on ? 'border-gold text-ivory' : 'border-transparent text-ivory/80 hover:text-ivory'} ${className}`}
    />
  )
}
