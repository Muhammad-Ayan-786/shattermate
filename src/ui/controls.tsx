import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BackIcon } from './icons'

/* One of a few, as plain words. A thin gold line marks the one in use. */
export function Choices<T extends string>({ label, value, options, change, className = '' }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; change: (value: T) => void; className?: string
}) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-x-6 ${className}`}>
      {options.map(([id, text]) => (
        <label key={id} className="group flex min-h-11 cursor-pointer items-center">
          <input type="radio" name={name} checked={value === id} onChange={() => change(id)} className="peer sr-only" />
          <span className="border-b border-transparent pb-1 text-ivory/70 transition-colors group-hover:text-ivory peer-checked:border-gold peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-offset-4 peer-focus-visible:outline-gold">{text}</span>
        </label>
      ))}
    </div>
  )
}

/* Steps along a thin gold line, each marked with a diamond. */
export function Steps<T extends string>({ label, value, options, change }: { label: string; value: T; options: readonly (readonly [T, string])[]; change: (value: T) => void }) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className="relative flex justify-between">
      <span aria-hidden className="absolute top-[1.1rem] right-10 left-10 h-px bg-gold/35" />
      {options.map(([id, text]) => (
        <label key={id} className="group relative flex min-h-14 w-20 cursor-pointer flex-col items-center gap-2 pt-3">
          <input type="radio" name={name} checked={value === id} onChange={() => change(id)} className="peer sr-only" />
          <span className="size-3 rotate-45 border border-gold/60 bg-obsidian transition-colors group-hover:border-gold peer-checked:border-gold peer-checked:bg-gold peer-focus-visible:outline peer-focus-visible:outline-offset-4 peer-focus-visible:outline-gold" />
          <span className="text-ivory/70 transition-colors group-hover:text-ivory peer-checked:text-ivory">{text}</span>
        </label>
      ))}
    </div>
  )
}

export function Slider({ label, value, max = 1, step = .05, shown, change }: { label: string; value: number; max?: number; step?: number; shown: string; change: (v: number) => void }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-4">
      <input
        type="range" aria-label={label} aria-valuetext={shown} min="0" max={max} step={step} value={value} onChange={(e) => change(+e.target.value)}
        className="line-slider h-11 min-w-0 flex-1" style={{ '--at': `${(value / max) * 100}%` } as React.CSSProperties}
      />
      <span className="w-8 text-right tabular-nums">{shown}</span>
    </span>
  )
}

export function Switch({ label, on, disabled, change }: { label: string; on: boolean; disabled?: boolean; change: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={disabled} onClick={() => change(!on)} className="flex min-h-11 items-center gap-3 disabled:cursor-default disabled:opacity-40">
      <span className={`flex h-4 w-10 items-center border px-0.5 transition-colors ${on ? 'border-gold bg-gold/25' : 'border-ivory/40'}`}>
        <span className={`h-2.5 w-3.5 transition-transform ${on ? 'translate-x-5 bg-gold' : 'bg-ivory/60'}`} />
      </span>
      <span className="w-6 text-left">{on ? 'On' : 'Off'}</span>
    </button>
  )
}

/* The one main action of a screen. */
export function Action({ className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={`min-h-12 rounded-[2px] border border-gold bg-obsidian/40 px-10 text-lg transition-colors hover:bg-gold/15 ${className}`} />
}

export function Back({ to, children = 'Back' }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to} replace className="lifted group absolute top-[max(1rem,env(safe-area-inset-top))] left-6 inline-flex min-h-11 items-center gap-2.5 text-ivory/85 transition-colors hover:text-ivory wide:left-10 short:top-1">
      <BackIcon />{children}
    </Link>
  )
}
