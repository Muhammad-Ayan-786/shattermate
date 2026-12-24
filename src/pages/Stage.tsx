import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Curtain } from '@/app/Curtain'
import { hasWebGL2 } from '@/app/webgl'
import { startSound } from '@/audio/sound'
import { startAutosave } from '@/storage/autosave'
import { useView } from '@/stores/view'

const Scene = lazy(() => import('@/scene/Scene'))

/* One 3D scene stays behind every page, so going from page to page is a camera move and not a reload. */
export function Stage() {
  const [able] = useState(hasWebGL2), ready = useView((s) => s.ready), veiled = useView((s) => s.veiled), { pathname } = useLocation(), playing = pathname === '/play/game' || pathname === '/puzzle' || pathname.startsWith('/history/')
  useEffect(startSound, [])
  useEffect(startAutosave, [])
  if (!able) return <Curtain open={false} problem="This browser cannot show 3D graphics. Please update it, or turn on hardware acceleration in its settings." />
  return (
    <div className="relative h-dvh overflow-hidden">
      <Guard>
        <div
          id="board" className="absolute inset-0 touch-none" role="application" tabIndex={0} inert={!playing}
          aria-label="Chess board. Arrow keys move the marker, Enter picks up and puts down, Escape cancels."
        >
          <Suspense fallback={null}><Scene /></Suspense>
        </div>
        {/* darker corners, as a lens would give */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgb(5_8_12/.62)_128%)]" />
        <div className={`pointer-events-none absolute inset-0 bg-obsidian transition-opacity ${veiled ? 'opacity-100 duration-300' : 'opacity-0 duration-700'}`} />
        <Outlet />
        <Curtain open={ready} />
      </Guard>
    </div>
  )
}

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { console.error(error) }
  render() {
    return this.state.failed ? <Curtain open={false} problem="The scene could not be loaded. Check your connection and reload the page." /> : this.props.children
  }
}
