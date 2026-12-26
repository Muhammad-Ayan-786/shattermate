import { expect, test, type Page } from '@playwright/test'
import { keyboard, loaded, moves } from './hands'

async function twoPlayers(page: Page, clock = 'Untimed') {
  await page.goto('/play?quality=low'); await loaded(page)
  await page.getByRole('link', { name: 'Two Players' }).click()
  await page.getByText(clock, { exact: true }).click()
  await page.getByRole('button', { name: 'Begin' }).click()
  await expect(page).toHaveURL(/play\/game/)
  await expect(page.getByRole('heading', { name: 'White to move' })).toBeVisible()      // the address changes a moment before the page does
}

test('the landing page can be used before the 3D scene arrives', async ({ page }) => {
  await page.route('**/*.glb', () => {})               // never answered
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Shattermate' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Play now' }).first().click()
  await expect(page).toHaveURL(/\/play$/)
})

const scene = (page: Page) => page.locator('nav[aria-label=Scenes] [aria-current=step]')

test('nobody rushes past the capture on the landing page, however fast they scroll', async ({ page }) => {
  await page.goto('/?quality=low'); await loaded(page)
  await page.mouse.move(400, 300)
  const seen: Record<string, number> = {}, start = Date.now()
  let next = 0
  while (!seen['Four skies'] && Date.now() - start < 25_000) {           // a busy computer takes longer to load
    await page.mouse.wheel(0, 400)
    if (Date.now() > next) { const name = await scene(page).getAttribute('aria-label'); seen[name!] ??= Date.now(); next = Date.now() + 60 }
    await page.waitForTimeout(25)
  }
  expect(Object.keys(seen).slice(-4)).toEqual(['Glass', 'Obsidian', 'Capture', 'Four skies'])
  expect(seen['Four skies'] - seen['Capture']).toBeGreaterThan(6000)      // the flight there, and the whole capture
  await page.keyboard.press('Home')
  await expect(scene(page)).toHaveAttribute('aria-label', 'The two kings', { timeout: 9000 })
})

test('a theme picked on the landing page is remembered', async ({ page }) => {
  await page.goto('/?quality=low'); await loaded(page)
  await page.getByRole('button', { name: 'Four skies' }).click()
  await page.getByText('Night', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Night' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Aurora' })).toBeVisible()          // and the round goes on from there
  await expect(scene(page)).toHaveAttribute('aria-label', 'Four skies')
  expect(await page.evaluate(() => JSON.parse(localStorage['skygambit.settings']).state.theme)).toBe('night')
})

test('Play Now shows the board even when the landing page is taken away mid-frame', async ({ page }) => {
  await page.goto('/?quality=low'); await loaded(page)
  await page.locator('main > picture.opacity-0').waitFor({ state: 'attached' })
  // the page has no height for a few frames, as in the moment it is removed
  await page.evaluate(() => { document.querySelector('main')!.style.display = 'none' })
  await page.waitForTimeout(200)
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent === 'Play now')!.click() })
  await page.getByRole('link', { name: 'Two Players' }).waitFor()          // the opening has played
  await page.waitForTimeout(2200)
  // empty sky packs into a tiny picture, a board does not
  const right = await page.screenshot({ clip: { x: 640, y: 200, width: 600, height: 450 } })
  expect(right.length).toBeGreaterThan(150_000)
})

test('the opening plays when coming in, can be skipped, and stays away afterwards', async ({ page }) => {
  const line = page.getByRole('link', { name: 'Two Players' }), skip = page.getByRole('button', { name: 'Skip' })
  await page.goto('/?quality=low'); await loaded(page)
  await page.getByRole('button', { name: 'Play now' }).first().click()
  await expect(skip).toBeVisible()
  await expect(line).toBeHidden()
  await expect(line).toBeVisible()                     // it ends by itself
  await expect(skip).toBeHidden()
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.goBack()
  await expect(line).toBeVisible({ timeout: 500 })
  await page.reload(); await loaded(page)
  await page.keyboard.press('Enter')                   // skips, and does not press what is behind
  await expect(line).toBeVisible({ timeout: 700 })
  await expect(page).toHaveURL(/\/play(\?|$)/)
})

test('the logo in the main menu leads back to the front page', async ({ page }) => {
  await page.goto('/play?quality=low'); await loaded(page)
  await page.getByRole('link', { name: 'to the front page' }).click()
  await expect(page.getByRole('button', { name: 'Play now' }).first()).toBeVisible()
  await expect(page).toHaveURL(/:\d+\/$/)
})

test('two players finish a game by keyboard, and it can be replayed', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('skygambit.settings', JSON.stringify({ state: { swing: false }, version: 2 })))       // the arrows follow the seat
  await twoPlayers(page)
  const play = keyboard(page)
  for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) await play(m)
  await expect(page.getByRole('heading', { name: 'Checkmate' })).toBeVisible()
  await page.getByRole('button', { name: 'Replay' }).click()
  await expect(page).toHaveURL(/history\/.+/)
  await expect(moves(page)).toContainText('Qh4')
})

test('games can be deleted from History, one or all, and stay deleted', async ({ page }) => {
  await twoPlayers(page)
  const rows = page.getByRole('region', { name: 'History' }).getByRole('listitem')
  for (let n = 0; n < 3; n++) {
    if (n) { await page.goto('/play/new?quality=low'); await loaded(page); await page.getByRole('button', { name: 'Begin' }).click(); await expect(page.getByRole('heading', { name: 'White to move' })).toBeVisible() }
    await keyboard(page)('e2e4'); await expect(page.getByRole('heading', { name: 'Black to move' })).toBeVisible()
  }
  await page.goto('/history?quality=low'); await loaded(page); await expect(rows).toHaveCount(3)
  await rows.first().getByRole('button', { name: /^Delete/ }).click(); await page.getByRole('button', { name: 'Keep' }).click(); await expect(rows).toHaveCount(3)
  await rows.first().getByRole('button', { name: /^Delete/ }).click(); await rows.first().getByRole('button', { name: 'Delete', exact: true }).click(); await expect(rows).toHaveCount(2)
  await page.reload(); await loaded(page); await expect(rows).toHaveCount(2)      // the game that was on the board does not come back
  await page.getByRole('button', { name: 'Delete all' }).click(); await page.getByRole('button', { name: 'Delete all' }).click()
  await expect(page.getByText('No games yet')).toBeVisible()
  await page.reload(); await loaded(page); await expect(page.getByText('No games yet')).toBeVisible()
})

test('a move made with the mouse survives a refresh', async ({ page }) => {
  await twoPlayers(page)
  await page.waitForTimeout(1500)                      // the camera sits down
  await page.mouse.click(683, 500); await page.mouse.click(679, 377)
  await expect(moves(page)).toContainText('e4')
  await page.getByRole('button', { name: 'Move list' }).click()          // the list can be put away and brought back
  await expect(moves(page)).toHaveCount(0)
  await page.keyboard.press('m')
  await expect(moves(page)).toContainText('e4')
  await page.waitForTimeout(600)
  await page.goto('/play'); await loaded(page)
  await page.getByRole('link', { name: 'Continue' }).click()
  await expect(moves(page)).toContainText('e4')
})

test('the computer answers', async ({ page }) => {
  await page.goto('/play/new/computer?quality=low'); await loaded(page)
  await page.getByText('White', { exact: true }).click()
  await page.getByRole('button', { name: 'Begin' }).click()
  await page.waitForTimeout(500)
  await keyboard(page)('e2e4')
  await expect(moves(page).getByRole('listitem').first()).toContainText(/1\s*e4\s*\S+/, { timeout: 20_000 })
})

test('the daily puzzle shows its answer', async ({ page }) => {
  await page.goto('/puzzle?quality=low'); await loaded(page)
  await page.getByRole('button', { name: 'Answer' }).click()
  await expect(page.getByRole('heading', { name: 'Answer' })).toBeVisible({ timeout: 25_000 })
})

test('without 3D graphics the game says so', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.goto('/play')
  await expect(page.getByText('This browser cannot show 3D graphics')).toBeVisible()
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  test('a game is played by touch, and nothing is wider than the screen', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/play'); await loaded(page)
    await page.getByRole('link', { name: 'Two Players' }).tap()
    await page.getByRole('button', { name: 'Begin' }).tap()
    await page.waitForTimeout(2000)
    await page.touchscreen.tap(204, 452); await page.touchscreen.tap(204, 400)
    await expect(page.locator('p', { hasText: /1\s*e4/ })).toBeVisible()
    for (const path of ['/play', '/play/new/computer', '/settings', '/history', '/puzzle']) {
      await page.goto(path)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    expect(errors).toEqual([])
  })
})

test('the game can be installed, and Settings offers it', async ({ page, browser }) => {
  const answer = await page.request.get('/manifest.webmanifest'), app = await answer.json()
  expect(answer.ok()).toBe(true)
  for (const { src, sizes } of app.icons) {
    const picture = await (await page.request.get(src)).body()
    expect(`${picture.readUInt32BE(16)}x${picture.readUInt32BE(20)}`, src).toBe(sizes)                // a PNG says its size at the start
  }
  await page.goto('/settings?quality=low'); await loaded(page)
  const button = page.getByRole('button', { name: 'Install', exact: true })
  await expect(button).toHaveCount(0)
  await page.evaluate(() => { dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: async () => { document.title = 'asked' } })) })
  await button.click(); await expect(page).toHaveTitle('asked'); await expect(button).toHaveCount(0)
  const phone = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', viewport: { width: 390, height: 844 } }), there = await phone.newPage()
  await there.goto('/settings?quality=low'); await expect(there.getByText('Add to Home Screen')).toBeAttached()
  await phone.close()
})
