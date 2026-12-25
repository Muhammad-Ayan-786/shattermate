import { Logo } from '@/ui/Logo'

/* Covers the page while the scene loads, or says why it cannot. Two lines meet in the middle, as the two kings will. */
export function Curtain({ open, quick, problem }: { open: boolean; quick?: boolean; problem?: string }) {
  return (
    <div
      role="status"
      aria-hidden={open}
      className={`pointer-events-none fixed inset-0 z-10 grid place-items-center bg-obsidian px-6 text-center transition-opacity motion-reduce:transition-none ${quick ? 'duration-300' : 'duration-[1400ms]'} ${open ? 'opacity-0' : 'opacity-100'}`}
    >
      <div>
        <Logo className="mx-auto w-72" />
        {problem ? (
          <p className="mt-6 max-w-sm leading-relaxed">{problem}</p>
        ) : (
          <>
            <span className="mx-auto mt-6 flex h-px w-40 bg-gold/20">
              <span className="h-full flex-1 origin-left animate-[meet_1.5s_cubic-bezier(.6,0,.2,1)_infinite] bg-gold" />
              <span className="h-full flex-1 origin-right animate-[meet_1.5s_cubic-bezier(.6,0,.2,1)_infinite] bg-ivory" />
            </span>
            <span className="sr-only">Loading</span>
          </>
        )}
      </div>
      <style>{'@keyframes meet { from { transform: scaleX(0) } 60%, 75% { transform: scaleX(1); opacity: 1 } to { transform: scaleX(1); opacity: 0 } }'}</style>
    </div>
  )
}
