import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { calm } from '@/scene/calm'
import { skipOpening } from '@/stores/opening'
import { useView } from '@/stores/view'

/* What lies over the board during the opening: the dark before it, the flash of the blast, and the way to skip it.
   The kings themselves are in scene/pieces/Clash.ts. */
export function Opening() {
  const opening = useView((s) => s.opening), still = useView((s) => s.ready && !s.veiled), { pathname } = useLocation()
  const waiting = opening === 'waiting', holds = waiting || opening === 'clash' || opening === 'blast'

  // it starts once everything is ready to be drawn and the picture is dark
  useEffect(() => {
    if (!waiting || !still) return
    const wait = setTimeout(() => useView.setState({ opening: 'clash' }), 380)
    return () => clearTimeout(wait)
  }, [waiting, still])
  // leaving the menu ends it
  useEffect(() => { if (pathname !== '/play' && useView.getState().opening) useView.setState({ opening: null }) }, [pathname])
  useEffect(() => {
    if (!holds) return
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^(F\d+|Shift|Control|Alt|Meta)$/.test(e.key)) return
      e.preventDefault(); skipOpening()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [holds])

  const dark = waiting || (opening === 'blast' && calm())
  return (
    <>
      {/* only the duel is lit, until the blast lights everything */}
      <div className={`pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_74%_at_50%_52%,transparent_30%,rgb(11_11_13/.72)_72%,rgb(11_11_13/.95)_100%)] transition-opacity ${waiting || opening === 'clash' ? 'opacity-100' : 'opacity-0 duration-500'}`} />
      <div className={`pointer-events-none absolute inset-0 bg-obsidian transition-opacity ${dark ? 'opacity-100 duration-300' : 'opacity-0 duration-1000'}`} />
      {(opening === 'blast' || opening === 'after') && !calm() && <div aria-hidden className="flash pointer-events-none absolute inset-0" />}
      {holds && (
        <button type="button" onClick={skipOpening} className="group absolute inset-0 cursor-default outline-none">
          <span className="lifted arrive absolute right-7 bottom-[max(2rem,env(safe-area-inset-bottom))] py-2 text-ivory/70 transition-colors group-hover:text-ivory wide:right-[5vw]">Skip</span>
        </button>
      )}
    </>
  )
}
