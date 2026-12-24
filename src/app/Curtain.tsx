/* Covers the page while the scene loads, or says why it cannot. */
export function Curtain({ open, problem }: { open: boolean; problem?: string }) {
  return (
    <div
      role="status"
      aria-hidden={open}
      className={`pointer-events-none fixed inset-0 z-10 grid place-items-center bg-obsidian px-6 text-center transition-opacity duration-[1400ms] motion-reduce:transition-none ${open ? 'opacity-0' : 'opacity-100'}`}
    >
      <div>
        <p className="font-title text-4xl">Skygambit</p>
        {problem ? (
          <p className="mt-6 max-w-sm leading-relaxed">{problem}</p>
        ) : (
          <>
            <span className="mx-auto mt-6 block h-px w-24 overflow-hidden bg-gold/25">
              <span className="block h-full w-1/3 animate-[slide_1.4s_ease-in-out_infinite_alternate] bg-gold" />
            </span>
            <span className="sr-only">Loading</span>
          </>
        )}
      </div>
      <style>{'@keyframes slide { from { transform: translateX(-100%) } to { transform: translateX(300%) } }'}</style>
    </div>
  )
}
