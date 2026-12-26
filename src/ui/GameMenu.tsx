import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { soloSide } from '@/core/seats'
import { hasBegun } from '@/core/online'
import { SIDE } from '@/core/words'
import { draw, resign as resignOnline, useOnline } from '@/online/online'
import { usePlay } from '@/stores/game'

/* The menu inside a game. The clocks stand still while it is open, except online: there nobody can stop them. */
export function GameMenu({ open, close, rematch, again = 'Rematch', online }: { open: boolean; close: () => void; rematch: () => void; again?: string; online?: { from: string; leave: () => void } }) {
  const box = useRef<HTMLDialogElement>(null), go = useNavigate(), { state, resign } = usePlay(), over = !!state.result, solo = soloSide(state.seats)
  const [sure, setSure] = useState<'resign' | 'leave' | null>(null)
  const asking = useOnline((s) => s.room?.draw ?? null), begun = hasBegun(state.moves.length), live = useOnline((s) => s.line === 'on') && begun
  useEffect(() => {
    const d = box.current!
    if (open && !d.open) { setSure(null); d.showModal() }
    if (!open && d.open) d.close()
  }, [open])
  const item = '-mx-4 block min-h-12 w-[calc(100%+2rem)] rounded-lg px-4 text-left text-lg text-ivory/85 transition-colors enabled:hover:bg-ivory/8 enabled:hover:text-ivory disabled:text-ivory/35'
  return (
    <dialog
      ref={box} aria-labelledby="game-menu" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close() }}
      className="smoked m-auto w-80 p-0 text-ivory backdrop:bg-obsidian/55"
    >
      <div className="px-9 pt-7 pb-5 short:pt-3 short:pb-2">
        <h2 id="game-menu" className="mb-4 font-title text-4xl leading-none short:mb-1 short:text-2xl">{over ? 'Game over' : online ? 'Menu' : 'Paused'}</h2>
        <button type="button" className={item} onClick={close}>{over ? 'Look at the board' : 'Continue'}</button>
        {over && <button type="button" className={item} onClick={() => { close(); rematch() }}>{again}</button>}
        {!online && <button type="button" className={item} onClick={() => go(solo ? '/play/new/computer' : '/play/new')}>New game</button>}
        {online && !over && <button type="button" className={item} disabled={!live || asking === 'yours'} onClick={() => { close(); void draw() }}>{asking === 'theirs' ? 'Accept the draw' : asking === 'yours' ? 'Draw offered' : 'Offer a draw'}</button>}
        {online && !over && <button type="button" className={item} disabled={!live} onClick={() => { if (sure === 'resign') { close(); void resignOnline() } else setSure('resign') }}>{sure === 'resign' ? 'Yes, resign' : 'Resign'}</button>}
        <button type="button" className={item} onClick={() => go('/settings', { state: { from: online?.from ?? '/play/game' } })}>Settings</button>
        {!over && !online && <button type="button" className={item} disabled={!state.moves.length} onClick={() => { if (sure) { close(); resign() } else setSure('resign') }}>{sure ? solo ? 'Yes, resign' : `Yes, ${SIDE[state.turn]} resigns` : 'Resign'}</button>}
        {online && !over
          ? <button type="button" className={item} onClick={() => { if (sure === 'leave') { online.leave(); go('/play') } else setSure('leave') }}>{sure !== 'leave' ? 'Leave the game' : begun ? 'Yes, leave and lose' : 'Yes, leave the game'}</button>
          : <button type="button" className={item} onClick={() => { online?.leave(); go('/play') }}>Main menu</button>}
      </div>
    </dialog>
  )
}
