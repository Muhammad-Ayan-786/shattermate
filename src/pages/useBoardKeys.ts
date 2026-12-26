import { useLayoutEffect } from 'react'
import { usePlay } from '@/stores/game'

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

/* Plays by keyboard. `leave` is what Escape does when nothing is picked up.
   A layout effect, so that it listens from the moment the board is shown: an ordinary one can come later on a busy computer. */
export function useBoardKeys(leave: () => void) {
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target !== document.body && (e.target as HTMLElement).id !== 'board') return         // a button or panel has the keyboard
      const { step, press, cancel, chosen, cursor } = usePlay.getState()
      if (STEPS[e.key]) step(...STEPS[e.key])
      else if (e.key === 'Enter' || e.key === ' ') press()
      else if (e.key === 'Escape') { if (chosen || cursor) cancel(); else leave() }
      else return
      e.preventDefault()
    }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [leave])
}
