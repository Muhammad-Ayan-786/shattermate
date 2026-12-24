import type { Game } from '@/core/game'
import { gameFrom, recordOf } from '@/core/record'
import type { GameState } from '@/core/types'

/* The game in progress. It is kept in localStorage because that still works while a page is closing. */
const KEY = 'skygambit.game'

export function saveGame(state: GameState) {
  try { localStorage.setItem(KEY, JSON.stringify(recordOf(state, Date.now()))) } catch { /* private window or full disk: play goes on unsaved */ }
}
export function loadGame(): Game | null {
  try { return gameFrom(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return null }
}
