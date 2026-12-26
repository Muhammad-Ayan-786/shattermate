import { useLayoutEffect, useState } from 'react'
import { Link } from 'react-router'
import { BRAND } from '@/core/brand'
import { showCode } from '@/core/online'
import { useOnline } from '@/online/online'
import { unfinished, usePlay } from '@/stores/game'
import { takeOpening } from '@/stores/opening'
import { useView } from '@/stores/view'
import { Logo } from '@/ui/Logo'

const ITEMS: { text: string; to: string }[] = [
  { text: 'Play Computer', to: '/play/new/computer' }, { text: 'Two Players', to: '/play/new' }, { text: 'Play Online', to: '/online' }, { text: 'Daily Puzzle', to: '/puzzle' }, { text: 'History', to: '/history' }, { text: 'Settings', to: '/settings' },
]

/* The main menu is the floating board itself, with a few words beside it. */
export function Menu() {
  const going = usePlay((s) => unfinished(s.state))
  const online = useOnline((s) => (s.room && !s.trouble && !s.game?.state.result ? s.code : null))
  const items = [...(online ? [{ text: 'Back to Your Friend', to: `/online/${showCode(online)}` }] : []), ...(going ? [{ text: 'Continue', to: '/play/game' }] : []), ...ITEMS]
  const [over, setOver] = useState<string | null>(null), marked = over ?? items[0].text
  const hidden = useView((s) => s.opening !== null && s.opening !== 'after')
  useLayoutEffect(() => {
    usePlay.getState().leave()
    const { state, start } = usePlay.getState()
    if (state.result) start()                       // a finished game leaves the board
    useView.getState().show(takeOpening() ? 'clash' : 'menu')
  }, [])
  if (hidden) return <main className="absolute inset-0" />
  return (
    <main className="absolute inset-0 wide:bg-[linear-gradient(to_right,rgb(11_11_13/.72),transparent_58%)] tall:bg-[linear-gradient(to_top,rgb(11_11_13/.86)_22%,transparent_62%)]">
      <h1 className="arrive absolute wide:top-14 wide:left-[7.5vw] tall:inset-x-0 tall:top-[max(3.5rem,8vh)] tall:flex tall:justify-center short:top-5"><Link to="/" title="To the front page" aria-label={`${BRAND.name}, to the front page`} className="-m-3 block rounded-xl p-3 transition-[scale,filter] duration-300 hover:scale-[1.03] hover:brightness-110"><Logo className="w-72 drop-shadow-[0_2px_12px_rgb(11_11_13/.8)] tall:w-76 short:w-52" /></Link></h1>
      <nav aria-label="Main menu" className="arrive absolute wide:top-[54%] wide:left-[7.5vw] wide:-translate-y-1/2 tall:inset-x-7 tall:bottom-[max(2.5rem,env(safe-area-inset-bottom))] sm:tall:inset-x-16">
        <ul className="flex flex-col wide:gap-[1.4vh]" onPointerLeave={() => setOver(null)}>
          {items.map(({ text, to }) => (
            <li key={text} className="flex min-h-11 items-center font-title leading-tight wide:text-[clamp(1.45rem,5.6vh,3rem)] tall:min-h-[52px] tall:text-[1.9rem] sm:tall:text-4xl short:min-h-10">
              <Link to={to} onPointerEnter={() => setOver(text)} onFocus={() => setOver(text)} onBlur={() => setOver(null)}
                className={`lifted flex items-center gap-5 self-stretch transition-colors tall:w-full ${marked === text ? 'text-ivory' : 'text-ivory/65'}`}>
                {text}
                <span aria-hidden className={`flex origin-left items-center transition-[scale,opacity] duration-300 wide:w-32 tall:flex-1 ${marked === text ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'}`}>
                  <span className="h-px flex-1 bg-gold" /><span className="size-1.5 rotate-45 bg-gold" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  )
}
