import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { soloSide } from '@/core/seats'
import { SIDE } from '@/core/words'
import { usePlay } from '@/stores/game'

/* The menu inside a game. The clocks stand still while it is open, except online: there nobody can stop them. */
export function GameMenu({ open, close, rematch, online }: { open: boolean; close: () => void; rematch: () => void; online?: { from: string; leave: () => void } }) {
  const box = useRef<HTMLDialogElement>(null), go = useNavigate(), { state, resign } = usePlay(), over = !!state.result, solo = soloSide(state.seats)
  const [sure, setSure] = useState(false)
  useEffect(() => {
    const d = box.current!
    if (open && !d.open) { setSure(false); d.showModal() }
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
        {over && <button type="button" className={item} onClick={() => { close(); rematch() }}>{online ? 'New game' : 'Rematch'}</button>}
        {!online && <button type="button" className={item} onClick={() => go(solo ? '/play/new/computer' : '/play/new')}>New game</button>}
        <button type="button" className={item} onClick={() => go('/settings', { state: { from: online?.from ?? '/play/game' } })}>Settings</button>
        {!over && !online && <button type="button" className={item} disabled={!state.moves.length} onClick={() => { if (sure) { close(); resign() } else setSure(true) }}>{sure ? solo ? 'Yes, resign' : `Yes, ${SIDE[state.turn]} resigns` : 'Resign'}</button>}
        {online && !over
          ? <button type="button" className={item} onClick={() => { if (sure) { online.leave(); go('/play') } else setSure(true) }}>{sure ? 'Yes, leave the game' : 'Leave the game'}</button>
          : <button type="button" className={item} onClick={() => { online?.leave(); go('/play') }}>Main menu</button>}
      </div>
    </dialog>
  )
}
