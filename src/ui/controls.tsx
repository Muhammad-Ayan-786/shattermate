import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BackIcon } from './icons'

/* One of a few. The one in use is lit. */
export function Choices<T extends string>({ label, value, options, change, className = '' }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; change: (value: T) => void; className?: string
}) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-1.5 ${className}`}>
      {options.map(([id, text]) => (
        <label key={id} className="group flex cursor-pointer">
          <input type="radio" name={name} checked={value === id} onChange={() => change(id)} className="peer sr-only" />
          <span className={`${CHIP} flex min-h-10 items-center px-3.5 text-[15px] pointer-coarse:min-h-11`}>{text}</span>
        </label>
      ))}
    </div>
  )
}
const CHIP = 'rounded-lg border border-ivory/12 bg-ivory/[.03] text-ivory/70 transition-colors group-hover:border-ivory/30 group-hover:text-ivory peer-checked:border-gold peer-checked:bg-gold/16 peer-checked:text-ivory peer-focus-visible:outline peer-focus-visible:outline-offset-3 peer-focus-visible:outline-gold'

/* The same with something to look at above each name. */
export function Tiles<T extends string>({ label, value, options, change, className = '' }: {
  label: string; value: T; options: readonly { id: T; text: string; face: ReactNode }[]; change: (value: T) => void; className?: string
}) {
  const name = useId()
  return (
    <div role="radiogroup" aria-label={label} className={`grid auto-cols-fr grid-flow-col gap-2 ${className}`}>
      {options.map(({ id, text, face }) => (
        <label key={id} className="group flex min-w-0 cursor-pointer">
          <input type="radio" name={name} checked={value === id} onChange={() => change(id)} className="peer sr-only" />
          <span className={`${CHIP} flex w-full flex-col items-center justify-end gap-2 px-1 pt-3 pb-2 text-[15px] leading-tight short:gap-1 short:pt-2 short:pb-1.5`}>{face}<span>{text}</span></span>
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
      <span className="w-8 text-right text-ivory/80 tabular-nums">{shown}</span>
    </span>
  )
}

/* A pearl in a groove. The groove fills with gold as it rolls over. */
export function Switch({ label, on, disabled, change }: { label: string; on: boolean; disabled?: boolean; change: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={disabled} onClick={() => change(!on)} className="group -mr-1 grid min-h-11 shrink-0 place-items-center rounded-full px-1 focus-visible:outline-offset-0 disabled:cursor-default disabled:opacity-35">
      <span className={`flex h-7 w-[3.25rem] items-center rounded-full border p-[3px] shadow-[inset_0_2px_5px_rgb(0_0_0/.5)] transition-colors duration-300 ${on ? 'border-gold bg-gold/85' : 'border-ivory/20 bg-obsidian/60 group-enabled:group-hover:border-ivory/45'}`}>
        <span className={`size-5 rounded-full shadow-[0_2px_5px_rgb(0_0_0/.6)] transition-[translate,background-color] duration-300 ease-[cubic-bezier(.34,1.4,.5,1)] motion-reduce:transition-none ${on ? 'translate-x-6 bg-[radial-gradient(circle_at_35%_28%,#fff,#ede6d6_45%,#b9ad94)]' : 'bg-[radial-gradient(circle_at_35%_28%,#a7a49c,#6d6a64_50%,#3d3b38)]'}`} />
      </span>
    </button>
  )
}

/* The one main action of a screen. */
export function Action({ className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={`gleam min-h-13 rounded-xl bg-gold px-9 text-lg font-semibold text-obsidian shadow-[0_10px_34px_-10px_rgb(198_161_91/.75),0_1px_0_rgb(255_255_255/.45)_inset] transition-[background-color,scale] hover:bg-[#d6b26d] focus-visible:outline-2 focus-visible:outline-ivory active:scale-[.98] ${className}`} />
}
/* and those beside it */
export function Quiet({ className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={`min-h-13 rounded-xl border border-ivory/20 bg-obsidian/45 px-6 text-lg text-ivory/90 backdrop-blur-md transition-colors [text-shadow:none] hover:border-ivory/50 hover:text-ivory ${className}`} />
}

export function Back({ to, children = 'Back', onClick }: { to: string; children?: ReactNode; onClick?: () => void }) {
  return (
    <Link to={to} replace onClick={onClick} className="lifted group absolute top-[max(1rem,env(safe-area-inset-top))] left-6 z-10 inline-flex min-h-11 items-center gap-2.5 text-ivory/85 transition-colors hover:text-ivory wide:top-6 wide:left-10 short:top-1">
      <BackIcon />{children}
    </Link>
  )
}

/* The one panel of a page before a game: at the right of the board, or below it on an upright screen. */
export const PANEL = 'smoked arrive absolute overflow-y-auto px-6 py-7 text-lg wide:top-1/2 wide:right-10 wide:max-h-[calc(100dvh-2.5rem)] wide:w-[min(31rem,46vw)] wide:-translate-y-1/2 wide:px-9 wide:py-8 tall:inset-x-4 tall:bottom-[max(1rem,env(safe-area-inset-bottom))] sm:tall:inset-x-16 tall:max-h-[calc(100dvh-5.5rem)] short:py-4'
