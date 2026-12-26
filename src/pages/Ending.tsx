import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { describeEnd } from '@/core/words'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { Action, Quiet } from '@/ui/controls'
import { PieceIcon } from '@/ui/icons'

/* True a moment after the last piece has come to rest, so the ending is seen before it is named. */
export function useEnding() {
  const { id, result, moves } = usePlay((s) => s.state), still = useView((s) => s.settled) >= moves.length
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (!result || !still) return
    const t = setTimeout(() => setShown(id), 1500)
    return () => clearTimeout(t)
  }, [id, result, still])
  return !!result && shown === id
}

/* The end of a game: what happened, and where to go from here. */
export function Ending({ again, name = 'Rematch', waiting = false, note, look, leave }: { again: () => void; name?: string; waiting?: boolean; note?: string; look: () => void; leave?: () => void }) {
  const state = usePlay((s) => s.state), go = useNavigate(), [title, line] = describeEnd(state), { result } = state
  const side = result && result.kind !== 'draw' ? [result.winner] : (['w', 'b'] as const)
  const rule = 'h-px w-[min(16vw,11rem)] animate-[unroll_.9s_.25s_ease-out_both]'
  return (
    <section aria-labelledby="ending" className="absolute inset-0 px-6 pt-4 text-center bg-[radial-gradient(ellipse_75%_60%_at_50%_18%,rgb(11_11_13/.72),rgb(11_11_13/.5)_35%,rgb(11_11_13/.16)_72%,transparent)]">
      <div className="flex h-[56%] flex-col items-center justify-center">
        <div aria-hidden className="mb-5 flex items-center gap-6 short:hidden">
          <span className={`${rule} origin-right bg-[linear-gradient(to_left,var(--color-gold),transparent)]`} />
          <span className="arrive flex gap-2">{side.map((s) => <PieceIcon key={s} kind="k" side={s} className="h-14 w-9" />)}</span>
          <span className={`${rule} origin-left bg-[linear-gradient(to_right,var(--color-gold),transparent)]`} />
        </div>
        <h2 id="ending" className="herald lifted animate-[herald_1.1s_cubic-bezier(.2,.8,.2,1)_both] text-[clamp(1.9rem,min(7.4vw,13vh),6.2rem)] leading-none motion-reduce:animate-none">{title}</h2>
        <p className="lifted arrive mt-5 text-xl text-ivory/85 short:mt-1 short:text-base">{line}</p>
        {note !== undefined && <p role="status" className="lifted mt-3 min-h-7 text-lg text-gold short:mt-0 short:min-h-0 short:text-base">{note}</p>}
        <div className="arrive pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-3 short:mt-2">
          <Action onClick={again} disabled={waiting} className="disabled:opacity-70">{name}</Action>
          <Quiet onClick={look}>See the board</Quiet>
          {state.moves.length > 0 && <Quiet onClick={() => go(`/history/${state.id}`)}>Replay</Quiet>}
          <Quiet onClick={() => { leave?.(); go('/play') }}>Main menu</Quiet>
        </div>
      </div>
    </section>
  )
}
