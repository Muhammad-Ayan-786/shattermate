import type { IncomingMessage } from 'node:http'

/* At most `max` in any stretch of `span` milliseconds, counted for each name apart. Kept in memory only. */
export class Limiter {
  private seen = new Map<string, number[]>()
  constructor(private max: number, private span: number, private now: () => number = Date.now) {}
  /* Whether there is any left, without using it. */
  allows(name: string): boolean {
    const now = this.now()
    return (this.seen.get(name) ?? []).filter((t) => now - t < this.span).length < this.max
  }
  take(name: string): boolean {
    if (!this.allows(name)) return false
    const now = this.now()
    this.seen.set(name, [...(this.seen.get(name) ?? []).filter((t) => now - t < this.span), now])
    return true
  }
  forget() { const now = this.now(); for (const [name, times] of this.seen) if (now - times.at(-1)! >= this.span) this.seen.delete(name) }
  get size() { return this.seen.size }
}

/* Who is calling. Behind a host's own proxies the connection comes from them, and the caller is written in a header.
   Anyone can write that header too, so only the last `proxies` entries, added by the host, are believed. */
export function addressOf(request: Pick<IncomingMessage, 'headers' | 'socket'>, proxies: number): string {
  const named = String(request.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const chain = [...named, request.socket.remoteAddress ?? '']
  return network(chain[Math.max(0, chain.length - 1 - proxies)])
}

/* One home has billions of the new long addresses, but they all begin the same: the first half counts as one caller. */
export function network(address: string): string {
  const old = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (old) return old[1]
  if (!address.includes(':')) return address
  const [head, tail] = address.toLowerCase().split('%')[0].split('::'), start = head ? head.split(':') : [], end = tail ? tail.split(':') : []
  const all = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end]
  return all.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':')
}
