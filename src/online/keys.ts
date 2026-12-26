/* The keys to this player's seats, so that a refresh, or the link opened again, leads back to the same seat. */
const KEY = 'skygambit.online', KEPT = 8
type Kept = { code: string; key: string }[]

function read(): Kept {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(all) ? all.filter((k): k is Kept[number] => typeof k?.code === 'string' && typeof k?.key === 'string') : []
  } catch { return [] }
}
const write = (all: Kept) => { try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* private window: a refresh then loses the seat */ } }

export const keyFor = (code: string) => read().find((k) => k.code === code)?.key ?? null
export const keepKey = (code: string, key: string) => write([{ code, key }, ...read().filter((k) => k.code !== code)].slice(0, KEPT))
export const dropKey = (code: string) => write(read().filter((k) => k.code !== code))
