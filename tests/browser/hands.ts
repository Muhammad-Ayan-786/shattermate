import type { Page } from '@playwright/test'

export const loaded = (page: Page) => page.locator('[role=status][aria-hidden=true]').waitFor({ state: 'attached' })
export const moves = (page: Page) => page.getByRole('list', { name: 'Moves' })

/* Moves the marker with the arrow keys, as a player without a mouse would. The first press only shows it, in front of the king. */
export function keyboard(page: Page, side: 'w' | 'b' = 'w') {
  const right = side === 'w' ? 'ArrowRight' : 'ArrowLeft', left = side === 'w' ? 'ArrowLeft' : 'ArrowRight', away = side === 'w' ? 'ArrowUp' : 'ArrowDown', near = side === 'w' ? 'ArrowDown' : 'ArrowUp'
  let at = ''
  const go = async (to: string) => {
    if (!at) { await page.keyboard.press('ArrowUp'); at = side === 'w' ? 'e2' : 'e7' }
    const files = to.charCodeAt(0) - at.charCodeAt(0), ranks = +to[1] - +at[1]
    for (let i = 0; i < Math.abs(files); i++) await page.keyboard.press(files > 0 ? right : left)
    for (let i = 0; i < Math.abs(ranks); i++) await page.keyboard.press(ranks > 0 ? away : near)
    at = to
    await page.keyboard.press('Enter')
  }
  return async (move: string) => { await go(move.slice(0, 2)); await go(move.slice(2, 4)) }
}
