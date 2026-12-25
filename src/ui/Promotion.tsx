import { useEffect, useRef } from 'react'
import type { Promotion as Choice } from '@/core/types'
import { usePlay } from '@/stores/game'
import { PieceIcon } from './icons'

const CHOICES: [Choice, string][] = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]

/* Asks what a pawn should become. Escape or a press outside takes the move back. */
export function Promotion() {
  const asking = usePlay((s) => s.promoting), promote = usePlay((s) => s.promote)
  const turn = usePlay((s) => s.state.turn), box = useRef<HTMLDialogElement>(null), pressed = useRef(false)
  useEffect(() => {
    const d = box.current!
    if (asking && !d.open) { pressed.current = false; d.showModal() }
    if (!asking && d.open) d.close()
  }, [asking])
  // on touch screens the tap that opened this also clicks whatever appears under the finger,
  // so only a press that began inside it counts (clicks from the keyboard have detail 0)
  const real = (e: React.MouseEvent) => !e.detail || pressed.current
  return (
    <dialog
      ref={box} aria-labelledby="promotion-title"
      onPointerDown={() => { pressed.current = true }}
      onClick={(e) => { if (real(e) && e.target === e.currentTarget) promote(null) }}
      onClose={() => promote(null)}      // browsers may close it themselves on a second Escape
      onCancel={(e) => { e.preventDefault(); promote(null) }}
      className="smoked m-auto p-0 text-ivory backdrop:bg-obsidian/40"
    >
      <div className="px-5 py-6 sm:px-7">
        <h2 id="promotion-title" className="text-center font-title text-3xl leading-none">Promote to</h2>
        <div className="mt-6 grid grid-cols-4 gap-2">
          {CHOICES.map(([kind, name]) => (
            <button
              key={kind} type="button" value={kind} onClick={(e) => { if (real(e)) promote(kind) }}
              className="flex min-w-18 flex-col items-center gap-3 rounded-lg border border-ivory/12 bg-ivory/[.03] px-2 pt-4 pb-3 transition-colors hover:border-gold hover:bg-gold/16 sm:min-w-24"
            >
              <PieceIcon kind={kind} side={turn} className="h-14 w-9" />
              {name}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
