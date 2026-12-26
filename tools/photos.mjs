/* Photographs the game for public/images: the first picture of the landing page, the four skies, the small theme pictures,
   and the logo with the tab icon. Start `npm run dev`, then: node tools/photos.mjs [address] [hero|skies|themes|logo ...] */
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [at = 'http://localhost:5173', ...only] = process.argv.slice(2), wants = (n) => !only.length || only.includes(n)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] })
const THEMES = ['dusk', 'night', 'aurora', 'hall'], SIZES = { '': [1920, 1080], '-tall': [860, 1720], small: [1080, 720] }

async function open(size, path = '/?quality=high') {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' })
  await page.goto(at + path)
  await page.waitForFunction(() => window.skygambit && document.querySelector('[role=status][aria-hidden=true]'), null, { timeout: 60_000 })
  await page.addStyleTag({ content: 'main, main * { visibility: hidden !important }' })
  await page.waitForTimeout(2500)
  return page
}
/* Chrome itself writes the WebP file. */
async function save(page, name, [w, h], quality) {
  const png = (await page.screenshot()).toString('base64')
  const webp = await page.evaluate(async ({ png, w, h, quality }) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
    const canvas = new OffscreenCanvas(w, h); canvas.getContext('2d').drawImage(picture, 0, 0)
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer())
    let text = ''; for (const b of bytes) text += String.fromCharCode(b)
    return btoa(text)
  }, { png, w, h, quality })
  const bytes = Buffer.from(webp, 'base64')
  writeFileSync(new URL(`../public/images/${name}.webp`, import.meta.url), bytes)
  console.log(name, `${Math.round(bytes.length / 1024)} KB`)
}
async function skies(page, name, size, quality) {
  await page.evaluate(() => document.querySelectorAll('nav[aria-label=Scenes] button')[4].click())
  // all four are taken from one place, where the Moon would be behind the camera: for its picture it takes the place of the sun.
  // An upright picture is narrow: the sun moves in too, and both stand lower, clear of the logo
  await page.evaluate(async () => { const file = performance.getEntriesByType('resource').find((r) => r.name.includes('/themes/themes.ts')).name, { night, dusk } = (await import(file)).THEMES; const tall = innerHeight > innerWidth; night.sun.set(-.915, tall ? .088 : .135, -.385).normalize(); if (tall) dusk.sun.copy(night.sun); night.light.at.splice(0, 3, -14, 7, -6) })
  await page.waitForTimeout(1500)
  for (const theme of THEMES) {
    await page.evaluate((theme) => skygambit.settings.setState({ theme }), theme)
    await page.waitForTimeout(4000)
    await save(page, name(theme), size, quality)
  }
}
for (const tall of ['', '-tall']) if (wants('hero') || wants('skies')) {
  const page = await open(SIZES[tall])
  if (wants('hero')) await save(page, `hero${tall}`, SIZES[tall], .8)
  if (wants('skies')) await skies(page, (t) => `sky-${t}${tall}`, SIZES[tall], .8)
  await page.close()
}
if (wants('themes')) { const page = await open(SIZES.small); await skies(page, (t) => `theme-${t}`, [540, 360], .78); await page.close() }
if (wants('logo')) {
  const page = await browser.newPage()
  await page.goto(at + '/tools/logo.html'); await page.waitForFunction(() => document.title === 'ready')
  const keep = async (name, make, options) => { const { w, h, data } = await page.evaluate(([make, options]) => window[make](options), [make, options]), bytes = Buffer.from(data, 'base64'); writeFileSync(new URL(`../public/${name}`, import.meta.url), bytes); console.log(name, `${w} x ${h}`, `${Math.round(bytes.length / 1024)} KB`) }
  for (const width of [640, 1840]) await keep(`images/logo-${width}.webp`, 'logo', { width, quality: .9 })
  for (const what of ['letters', 'left', 'right']) await keep(`images/logo-${what}.webp`, 'logo', { what, width: 1840, quality: .88 })
  for (const size of [16, 32, 48, 192, 512]) await keep(`icon-${size}.png`, 'icon', { size })
  await keep('icon-apple.png', 'icon', { size: 180, ground: '#0b0b0d', high: .7, from: .74 })          // iPhones put their own black behind a clear picture
  await keep('icon-full.png', 'icon', { size: 512, ground: '#0b0b0d', high: .95, from: .72 })          // Android cuts its own shape out of this one: only the middle four fifths are safe
  await page.close()
}
await browser.close()
