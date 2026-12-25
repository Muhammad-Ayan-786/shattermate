import { useView } from './view'

/* The opening: two kings clash and the game comes out of the blast. It plays when someone comes in from outside:
   by Play Now, or by opening the menu's address. Going back to the menu later does not play it again. */
let due = location.pathname === '/play'

export const enterWithOpening = () => { due = true }

/* The menu calls this as it appears. True while the opening still has the board. */
export function takeOpening(): boolean {
  if (due) { due = false; useView.setState({ opening: 'waiting' }) }
  return holdsBoard()
}
export const holdsBoard = () => { const { opening } = useView.getState(); return opening !== null && opening !== 'after' }

/* The blast has died down: the camera rises to the menu, whose words appear. */
export function openMenu(opening: 'after' | null) {
  useView.setState({ opening })
  useView.getState().show('menu')
}
export const skipOpening = () => { if (holdsBoard()) openMenu(null) }
