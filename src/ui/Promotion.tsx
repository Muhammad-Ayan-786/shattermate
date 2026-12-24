import { useEffect, useRef } from 'react'
import type { Promotion as Choice } from '@/core/types'
import { usePlay } from '@/stores/game'

const CHOICES: [Choice, string][] = [['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight']]

/* Asks what a pawn should become. Escape or a press outside takes the move back. */
export function Promotion() {
  const asking = usePlay((s) => s.promoting), promote = usePlay((s) => s.promote)
  const box = useRef<HTMLDialogElement>(null), pressed = useRef(false)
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
      <div className="px-8 pt-6 pb-5 sm:px-10">
        <h2 id="promotion-title" className="text-center font-title text-2xl">Promote to</h2>
        <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 sm:grid-cols-4">
          {CHOICES.map(([kind, name]) => (
            <button
              key={kind} type="button" value={kind} onClick={(e) => { if (real(e)) promote(kind) }}
              className="min-h-12 min-w-20 border-b border-gold/40 text-lg transition-colors hover:border-gold focus-visible:border-gold"
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
