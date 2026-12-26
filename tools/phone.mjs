/* Opens the game and its server to the other devices on the same Wi-Fi, to try it on a real phone.
   Nothing goes on the internet. Ctrl+C ends both. */
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { networkInterfaces } from 'node:os'

const PAGE = 4173, SERVER = 3001
// this computer's address at home. Those of virtual machines and VPNs lead nowhere from a phone
const VIRTUAL = /vethernet|wsl|virtual|vmware|docker|hyper-v|loopback|tailscale|vpn|bluetooth/i, HOME = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/
const all = Object.entries(networkInterfaces()).flatMap(([name, list]) => (VIRTUAL.test(name) ? [] : list.filter((a) => a.family === 'IPv4' && !a.internal && HOME.test(a.address)).map((a) => ({ name, address: a.address }))))
const { address } = all.find((a) => /wi-?fi|wlan|wireless/i.test(a.name)) ?? all[0] ?? {}
if (!address) { console.error('This computer is not on a home network. Connect it to the Wi-Fi first.'); process.exit(1) }

const free = (port) => new Promise((yes) => { const s = createServer().once('error', () => yes(false)).once('listening', () => s.close(() => yes(true))).listen(port) })
for (const [port, what] of [[SERVER, 'the online server (npm run server)'], [PAGE, 'another test page']]) {
  if (!(await free(port))) { console.error(`Port ${port} is in use, probably by ${what}. Stop it with Ctrl+C, then try again.`); process.exit(1) }
}

const site = `http://${address}:${PAGE}`, running = []
const run = (file, args, env = {}) => { const p = spawn(process.execPath, [file, ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, ...env } }); running.push(p); return p }
const stop = () => { for (const p of running) p.kill(); process.exit() }
process.on('SIGINT', stop); process.on('SIGTERM', stop)

console.log('Building the game. This takes a few seconds.')
const built = await new Promise((done) => run('node_modules/vite/bin/vite.js', ['build', '--logLevel', 'error'], { VITE_SERVER: '' }).once('exit', done))
if (built) process.exit(1)
for (const p of [
  run('node_modules/tsx/dist/cli.mjs', ['server/index.ts'], { SITE: `${site},http://localhost:${PAGE}`, PORT: String(SERVER) }),
  run('node_modules/vite/bin/vite.js', ['preview', '--host', '--port', String(PAGE), '--strictPort']),
]) p.once('exit', () => { console.error('One of the two stopped.'); stop() })
console.log(`\n  On the phone, on the same Wi-Fi, open:   ${site}\n  On this computer, open the same address.\n\n  If Windows asks, allow Node.js on private networks. Ctrl+C ends it.\n`)
