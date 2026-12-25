import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { gameFrom, type GameRecord } from '@/core/record'
import type { GameState } from '@/core/types'
import { soloSide } from '@/core/seats'
import { describeGame } from '@/core/words'
import { dropAll, dropGame, listGames } from '@/storage/history'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { Back } from '@/ui/controls'
import { DeleteIcon, PieceIcon } from '@/ui/icons'
import { Position, Shapes } from '@/ui/Position'

export const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ')

/* Takes one game, or every game, out of History for good. If it was also the one on the board, a new one is set up there. */
export async function forget(id?: string) {
  const { leave, start } = usePlay.getState()
  leave()
  const { state } = usePlay.getState()
  if (id ? state.id === id : state.moves.length) start()
  await (id ? dropGame(id) : dropAll())
}

const ALL = 'all'
/* Every game played on this device, the latest first. */
export function History() {
  const [games, setGames] = useState<Entry[] | null>(null), [failed, setFailed] = useState(false)
  const [asked, setAsked] = useState<string | null>(null), [said, setSaid] = useState('')          // the game someone may want to delete, or all of them
  const title = useRef<HTMLHeadingElement>(null)
  const read = useCallback(() => listGames().then((all) => setGames(all.flatMap((record) => { const state = gameFrom(record)?.state; return state ? [{ record, state }] : [] })), () => setFailed(true)), [])
  useEffect(() => {
    const { leave, start } = usePlay.getState()
    leave()
    if (usePlay.getState().state.result) start()                       // a finished game leaves the board, but not this list
    useView.getState().show('menu')
    void read()
  }, [read])
  useEffect(() => {
    if (!asked) return
    const down = (e: KeyboardEvent) => { if (e.key === 'Escape') setAsked(null) }
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [asked])
  async function remove(id?: string) {
    await forget(id); await read()                                      // what is shown is what is really left
    setAsked(null); setSaid(id ? 'Game deleted' : 'All games deleted')
    title.current?.focus({ preventScroll: true })
  }
  const many = games?.length ?? 0
  return (
    <main className="absolute inset-0 bg-obsidian/45">
      <Back to="/play" />
      <section aria-labelledby="history" className="smoked arrive absolute flex flex-col px-6 max-sm:px-4 pt-7 pb-4 text-lg wide:top-1/2 wide:left-[7.5vw] wide:max-h-[calc(100dvh-9rem)] wide:w-[min(40rem,85vw)] wide:-translate-y-1/2 wide:px-12 wide:pt-10 tall:inset-x-4 tall:top-20 tall:max-h-[calc(100dvh-6rem)] sm:tall:inset-x-16 sm:tall:px-12 short:max-h-[calc(100dvh-4rem)] short:translate-y-[calc(-50%+1.4rem)] short:pt-4">
        <div className="mb-6 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-3 short:mb-2 short:min-h-11">
          <h1 ref={title} tabIndex={-1} id="history" className="font-title text-5xl leading-none outline-none short:text-3xl">History</h1>
          {many > 1 && (asked === ALL
            ? <Sure text={`Delete all ${many} games?`} yes="Delete all" go={() => remove()} keep={() => setAsked(null)} />
            : <button type="button" onClick={() => setAsked(ALL)} className="min-h-11 rounded-lg px-3 text-base text-ivory/60 transition-colors hover:bg-ivory/8 hover:text-ivory max-sm:-mr-3 wide:-mr-3">Delete all</button>)}
        </div>
        <Shapes />
        <p className="sr-only" aria-live="polite">{said}</p>
        {failed ? <p className="py-6 text-ivory/80">Your saved games could not be read. This can happen in a private window.</p>
          : games && !games.length ? <p className="py-6 text-ivory/80">No games yet. Every game you play is kept here, on this device.</p>
          : <ul className="-mr-3 grid min-h-24 grid-cols-1 gap-2.5 overflow-x-hidden overflow-y-auto pr-3 pb-1 [&>li]:[contain-intrinsic-size:auto_138px] [&>li]:[content-visibility:auto]">
              {games?.map((g) => <Row key={g.record.id} {...g} asked={asked === g.record.id} ask={setAsked} remove={remove} />)}
            </ul>}
      </section>
    </main>
  )
}

/* Asks once more before something is gone for good. */
function Sure({ text, yes, go, keep }: { text: string; yes: string; go: () => Promise<void>; keep: () => void }) {
  const [busy, setBusy] = useState(false), button = 'min-h-11 rounded-lg border px-4 text-base transition-colors'
  return (
    <span className="arrive flex flex-wrap items-center gap-x-4 gap-y-2">
      <span>{text}</span>
      <span className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => { setBusy(true); void go() }} className={`${button} border-ember/70 bg-ember/15 hover:bg-ember/30`}>{yes}</button>
        <button type="button" autoFocus onClick={keep} className={`${button} border-ivory/15 text-ivory/80 hover:border-ivory/45 hover:text-ivory`}>Keep</button>
      </span>
    </span>
  )
}

type Entry = { record: GameRecord; state: GameState }
function Row({ record: game, state, asked, ask, remove }: Entry & { asked: boolean; ask: (id: string | null) => void; remove: (id: string) => Promise<void> }) {
  const [who, how] = describeGame(state), turns = Math.ceil(state.moves.length / 2)
  const me = soloSide(state.seats), won = state.result && state.result.kind !== 'draw' ? state.result.winner : null
  const card = 'group flex items-center gap-5 rounded-xl border p-3 max-sm:gap-3.5'
  const board = <Position fen={state.fen} from={me ?? 'w'} className="size-28 shrink-0 rounded-md transition-[scale] duration-500 group-hover:scale-[1.04] motion-reduce:transition-none max-sm:size-20" />
  if (asked) return <li><div className={`${card} border-ember/40 bg-ember/[.05]`}>{board}<Sure text="Delete this game?" yes="Delete" go={() => remove(game.id)} keep={() => ask(null)} /></div></li>
  return (
    <li className="relative">
      <Link to={`/history/${game.id}`} className={`${card} border-ivory/10 bg-ivory/[.03] pr-16 transition-colors max-sm:pr-11 hover:border-gold/70 hover:bg-gold/8 focus-visible:outline-offset-[-2px]`}>
        {board}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2.5 max-sm:gap-2 max-sm:text-base max-sm:leading-tight">
            {won && <PieceIcon kind="k" side={won} className="h-6 w-4 shrink-0" />}
            <span className={state.result ? '' : 'text-gold'}>{how}</span>
          </span>
          <span className="mt-1.5 block text-base text-ivory/75 max-sm:text-[15px]">{who}, {turns} move{turns === 1 ? '' : 's'}</span>
          <span className="block text-sm text-ivory/55">{when(game.savedAt)}</span>
        </span>
      </Link>
      <button type="button" aria-label={`Delete: ${how}, ${when(game.savedAt)}`} title="Delete" onClick={() => ask(game.id)} className="absolute top-1/2 right-3 grid max-sm:right-0 size-11 -translate-y-1/2 place-items-center rounded-lg text-ivory/45 transition-colors hover:bg-ivory/10 hover:text-ivory focus-visible:outline-offset-[-2px]"><DeleteIcon /></button>
    </li>
  )
}
