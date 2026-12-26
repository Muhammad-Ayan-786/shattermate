import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { keyboard, loaded, moves } from './hands'

/* Two people at two browsers, and the real server between them. */
const you = (page: Page) => page.getByRole('region', { name: 'You' }), friend = (page: Page) => page.getByRole('region', { name: 'Friend' })

async function invite(page: Page, clock = 'Rapid') {
  await page.goto('/play?quality=low'); await loaded(page)
  await page.getByRole('link', { name: 'Play Online' }).click()
  await page.getByText(clock, { exact: true }).click()
  await page.getByRole('button', { name: 'Create the game' }).click()
  await expect(page.getByText('Waiting for your friend')).toBeVisible()
  return page.getByLabel('Link to the game').inputValue()
}
const others: BrowserContext[] = []
async function other(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 420, height: 780 } })
  others.push(context)
  return context.newPage()
}
test.afterEach(async () => { for (const context of others.splice(0)) await context.close() })         // every open board costs the graphics card
async function both(page: Page, browser: Browser, clock?: string) {
  const link = await invite(page, clock), guest = await other(browser)
  await guest.goto(`${link}?quality=low`); await loaded(guest)
  await expect(guest.getByText('You play Black')).toBeVisible()
  await expect(page.getByText('Waiting for your friend')).toBeVisible()                    // looking takes nothing
  await guest.getByRole('button', { name: 'Join the game' }).click()
  for (const p of [page, guest]) await expect(you(p)).toBeVisible()
  return { link, guest }
}

test('a game with a friend, from the invitation to checkmate', async ({ page, browser }) => {
  const { guest } = await both(page, browser), white = keyboard(page), black = keyboard(guest, 'b')
  await expect(you(page)).toContainText('to move'); await expect(friend(guest)).toContainText('to move')
  await black('e7e5'); await expect(friend(guest)).toContainText('to move')                 // not yet Black's turn
  await guest.keyboard.press('Escape')
  await white('f2f3'); await expect(you(guest)).toContainText('to move')
  await guest.reload(); await loaded(guest); await expect(you(guest)).toContainText('to move')      // a refresh loses nothing
  const again = keyboard(guest, 'b')
  await again('e7e5'); await expect(moves(page)).toContainText('e5')
  await white('g2g4'); await expect(you(guest)).toContainText('to move')
  await again('d8h4')
  await expect(page.getByRole('heading', { name: 'Checkmate' })).toBeVisible(); await expect(page.getByText('Your friend wins in 2 moves')).toBeVisible()
  await expect(guest.getByText('You win in 2 moves')).toBeVisible()
})

test('a lost connection is said on both sides, and the game goes on after it', async ({ page, browser }) => {
  const wires: { close: () => Promise<void> }[] = []
  await page.routeWebSocket(/socket\.io/, (ws) => { ws.connectToServer(); wires.push(ws) })
  const { guest } = await both(page, browser)
  await keyboard(page)('e2e4'); await expect(you(guest)).toContainText('to move')
  let down = true
  await page.routeWebSocket(/socket\.io/, (ws) => { if (down) void ws.close(); else ws.connectToServer() })
  await page.route(/socket\.io.*polling/, (r) => (down ? r.abort() : r.continue()))
  for (const ws of wires) await ws.close()
  await expect(page.getByText('Reconnecting', { exact: true })).toBeVisible(); await expect(friend(guest)).toContainText('reconnecting')
  await keyboard(guest, 'b')('e7e5')                              // the friend may play meanwhile
  down = false
  await expect(page.getByText('Reconnecting', { exact: true })).toHaveCount(0); await expect(friend(guest)).not.toContainText('reconnecting')
  await expect(moves(page)).toContainText('e5')
})

/* Never more than three boards at once, and those on Low: the graphics card may drop a page otherwise. */
test('a third visitor is refused, and a second window takes over from the first', async ({ page, browser, context }) => {
  const { link, guest } = await both(page, browser, 'Untimed')
  const third = await other(browser)
  await third.goto(`${link}?quality=low`); await expect(third.getByRole('heading', { name: 'already has two players' })).toBeVisible()
  await third.close()
  const second = await context.newPage()
  await second.goto(`${link}?quality=low`); await expect(you(second)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'open in another window' })).toBeVisible()
  await expect(friend(guest)).not.toContainText('reconnecting')
})

test('a wrong code is told plainly', async ({ page }) => {
  await page.goto('/online?quality=low'); await loaded(page)
  await page.getByRole('button', { name: 'Have a code?' }).click()
  await page.getByLabel('Enter the code').fill('chess'); await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('A code has twelve letters and numbers')).toBeVisible()
  await page.getByLabel('Enter the code').fill('aaaa bbbb cccc'); await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: 'no longer here' })).toBeVisible()
})

test('a game against the computer waits underneath, untouched', async ({ page, browser }) => {
  await page.goto('/play?quality=low'); await loaded(page)
  await page.getByRole('link', { name: 'Two Players' }).click(); await page.getByText('Untimed', { exact: true }).click(); await page.getByRole('button', { name: 'Begin' }).click()
  await expect(page.getByRole('heading', { name: 'White to move' })).toBeVisible()
  await keyboard(page)('d2d4'); await expect(moves(page)).toContainText('d4')
  const { guest } = await both(page, browser)
  await keyboard(page)('e2e4'); await expect(you(guest)).toContainText('to move')
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.getByRole('button', { name: 'Leave the game' }).click(); await page.getByRole('button', { name: 'Yes, leave the game' }).click()
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(moves(page)).toContainText('d4'); await expect(moves(page)).not.toContainText('e4')
})

/* Both have moved once, so now leaving loses. */
async function begun(page: Page, browser: Browser) {
  const { guest } = await both(page, browser, 'Untimed'), white = keyboard(page), black = keyboard(guest, 'b')
  await white('e2e4'); await expect(you(guest)).toContainText('to move')
  await black('e7e5'); await expect(you(page)).toContainText('to move')
  return { guest, white, black }
}

test('a friend who closes the window has a minute to come back, then the game ends', async ({ page, browser }) => {
  test.setTimeout(130_000)
  const { guest } = await begun(page, browser), link = page.url()
  const again = await guest.context().newPage()
  await guest.close(); await expect(page.getByText('Your friend lost the connection')).toBeVisible(); await expect(page.getByRole('timer')).toHaveText(/^0:5\d$/)
  await again.goto(link); await expect(page.getByText('Your friend is back')).toBeVisible(); await expect(you(again)).toBeVisible()
  await again.close(); await expect(page.getByText('Your friend lost the connection')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your friend left' })).toBeVisible({ timeout: 75_000 }); await expect(page.getByText('You win after 1 move')).toBeVisible()
})

test('a friend who leaves on purpose ends the game at once, and both keep it in History', async ({ page, browser }) => {
  const { guest } = await begun(page, browser)
  await guest.getByRole('button', { name: 'Menu', exact: true }).click(); await guest.getByRole('button', { name: 'Leave the game' }).click(); await guest.getByRole('button', { name: 'Yes, leave and lose' }).click()
  await expect(page.getByRole('heading', { name: 'Your friend left' })).toBeVisible(); await expect(page.getByRole('button', { name: 'New game' })).toBeVisible()
  await guest.getByRole('link', { name: 'History' }).click(); await expect(guest.getByText('You lost, you left')).toBeVisible()
  await page.getByRole('button', { name: 'Replay' }).click(); await expect(page.getByText('You won, your friend left')).toBeVisible(); await expect(page.getByRole('button', { name: 'Resume' })).toHaveCount(0)
})

test('a draw is offered and agreed, and the rematch changes the colours', async ({ page, browser }) => {
  const { guest } = await begun(page, browser)
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.getByRole('button', { name: 'Offer a draw' }).click()
  await guest.getByRole('button', { name: 'Accept' }).click()
  for (const p of [page, guest]) await expect(p.getByText('You both agreed')).toBeVisible()
  await page.getByRole('button', { name: 'Rematch' }).click(); await expect(page.getByRole('button', { name: 'Waiting for your friend' })).toBeDisabled()
  await expect(guest.getByText('Your friend wants a rematch')).toBeVisible(); await guest.getByRole('button', { name: 'Play again' }).click()
  await expect(you(guest)).toContainText('to move'); await expect(friend(page)).toContainText('to move')
  await keyboard(guest)('d2d4'); await expect(you(page)).toContainText('to move')
})

test('without the server the page says so, and does not hang', async ({ page }) => {
  await page.routeWebSocket(/socket\.io/, (ws) => { void ws.close() }); await page.route(/socket\.io/, (r) => r.abort())
  await page.goto('/online?quality=low'); await loaded(page)
  await page.getByRole('button', { name: 'Create the game' }).click()
  await expect(page.getByText('The server is waking up')).toBeVisible()
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page.getByRole('link', { name: 'Play Online' })).toBeVisible()
})
