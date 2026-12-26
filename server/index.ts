import { startServer } from './server'

/* Settings come from the host. On this computer none are needed.
   PORT: where to listen. SITE: the game's own address, or several with commas. PROXIES: how many proxies the host puts in front. */
const { PORT = '3001', SITE, PROXIES = '0', NODE_ENV } = process.env
const HERE = [5173, 5178, 5184].map((port) => `http://localhost:${port}`)
if (NODE_ENV === 'production' && !SITE) {
  console.error('SITE is missing: the address of the game, for example https://example.com')
  process.exit(1)
}
const sites = SITE ? SITE.split(',').map((s) => new URL(s.trim()).origin) : HERE
// while building, one person makes many rooms
const limits = NODE_ENV === 'production' ? undefined : { create: 1000, codes: 1000, connections: 100 }
const server = await startServer({ port: Number(PORT), sites, proxies: Number(PROXIES), limits })
console.log(`Shattermate server on port ${server.port}, for ${sites.join(', ')}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void server.close().then(() => process.exit(0)) })
