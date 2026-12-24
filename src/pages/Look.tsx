import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import { Curtain } from '@/app/Curtain'
import { hasWebGL2 } from '@/app/webgl'
import { useView, type QualityName, type ViewName } from '@/stores/view'

const Scene = lazy(() => import('@/scene/Scene'))
const VIEWS: [ViewName, string][] = [['seat', 'Seat'], ['low', 'Low'], ['close', 'Close'], ['above', 'Above']]
const LEVELS: [QualityName, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]

/* Phase 1: the board, the pieces, the sky and the camera. No game yet. */
export function Look() {
  const [able] = useState(hasWebGL2)
  const ready = useView((s) => s.ready)
  if (!able) return <Curtain open={false} problem="This browser cannot show 3D graphics. Please update it, or turn on hardware acceleration in its settings." />
  return (
    <main className="relative h-dvh">
      <h1 className="sr-only">Skygambit</h1>
      <Guard>
        <div className="absolute inset-0 touch-none" aria-label="A chess board floating above the clouds. Drag to look around." role="img">
          <Suspense fallback={null}><Scene /></Suspense>
        </div>
        {/* darker corners, as a lens would give */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_52%,rgb(5_8_12/.62)_128%)]" />
        <Bar />
        <Curtain open={ready} />
      </Guard>
    </main>
  )
}

function Bar() {
  const { view, side, quality, speed, show, turn, setQuality } = useView()
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-10 gap-y-3 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[15px] sm:px-10">
      <div className="flex flex-wrap gap-x-6 gap-y-1" role="group" aria-label="View">
        {VIEWS.map(([name, label]) => <Pick key={name} on={view === name} onClick={() => show(name)}>{label}</Pick>)}
        <Pick on={side === 'b'} onClick={turn}>Other side</Pick>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1" role="group" aria-label="Quality">
        {LEVELS.map(([name, label]) => <Pick key={name} on={quality === name} onClick={() => setQuality(name)}>{label}</Pick>)}
        {speed && <span className="lifted w-14 text-right tabular-nums">{speed.fps} fps</span>}
      </div>
    </div>
  )
}

function Pick({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" aria-pressed={on} onClick={onClick}
      className={`lifted pointer-events-auto min-h-11 border-b transition-colors ${on ? 'border-gold text-ivory' : 'border-transparent text-ivory/80 hover:text-ivory'}`}
    >
      {children}
    </button>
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
