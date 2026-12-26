import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Curtain } from '@/app/Curtain'
import { Opening } from '@/app/Opening'
import { hasWebGL2 } from '@/app/webgl'
import { startSound } from '@/audio/sound'
import { startAutosave } from '@/storage/autosave'
import { useOnline } from '@/online/online'
import { useView } from '@/stores/view'

const Scene = lazy(() => import('@/scene/Scene'))

/* One 3D scene stays behind every page, so going from page to page is a camera move and not a reload. */
export function Stage() {
  const [able] = useState(hasWebGL2), [failed, setFailed] = useState(false), fail = useCallback(() => setFailed(true), []), ready = useView((s) => s.ready), veiled = useView((s) => s.veiled), opening = useView((s) => s.opening !== null), { pathname } = useLocation(), met = useOnline((s) => !!s.game), playing = pathname === '/play/game' || (met && pathname.startsWith('/online/')) || pathname === '/puzzle' || pathname.startsWith('/history/')
  useEffect(startSound, [])
  useEffect(startAutosave, [])
  const problem = !able ? 'This browser cannot show 3D graphics. Please update it, or turn on hardware acceleration in its settings.'
    : failed ? 'The scene could not be loaded. Check your connection and reload the page.' : undefined, front = pathname === '/'
  if (problem && !front) return <Curtain open={false} problem={problem} />
  return (
    <div className="relative h-dvh overflow-hidden">
      {!problem && (
        <Guard fail={fail}>
          <div
            id="board" className="absolute inset-0 touch-none" role="application" tabIndex={0} inert={!playing}
            aria-label="Chess board. Arrow keys move the marker, Enter picks up and puts down, Escape cancels."
          >
            <Suspense fallback={null}><Scene /></Suspense>
          </div>
          {/* darker corners, as a lens would give */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgb(5_8_12/.62)_128%)]" />
          <div className={`pointer-events-none absolute inset-0 bg-obsidian transition-opacity ${veiled ? 'opacity-100 duration-300' : 'opacity-0 duration-700'}`} />
        </Guard>
      )}
      <Guard fail={fail}><Outlet /></Guard>
      {!problem && <Opening />}
      {/* the landing page has a picture of its own to show while the scene loads */}
      <Curtain open={ready || front} quick={opening} />
    </div>
  )
}

class Guard extends Component<{ children: ReactNode; fail: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { console.error(error); this.props.fail() }
  render() { return this.state.failed ? null : this.props.children }
}
