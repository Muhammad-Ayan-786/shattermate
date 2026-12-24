import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { gameFrom, type GameRecord } from '@/core/record'
import type { GameState } from '@/core/types'
import { describeGame } from '@/core/words'
import { listGames } from '@/storage/history'
import { usePlay } from '@/stores/game'
import { useView } from '@/stores/view'
import { Back } from '@/ui/controls'

export const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ')

/* Every game played on this device, the latest first. */
export function History() {
  const [games, setGames] = useState<Entry[] | null>(null), [failed, setFailed] = useState(false)
  useEffect(() => {
    const { leave, start } = usePlay.getState()
    leave()
    if (usePlay.getState().state.result) start()                       // a finished game leaves the board, but not this list
    useView.getState().show('menu')
    listGames().then((all) => setGames(all.flatMap((record) => { const state = gameFrom(record)?.state; return state ? [{ record, state }] : [] })), () => setFailed(true))
  }, [])
  return (
    <main className="absolute inset-0 bg-obsidian/45">
      <Back to="/play" />
      <section aria-labelledby="history" className="smoked arrive absolute flex flex-col px-6 pt-7 pb-4 text-lg wide:top-1/2 wide:left-[7.5vw] wide:max-h-[calc(100dvh-9rem)] wide:w-[min(40rem,85vw)] wide:-translate-y-1/2 wide:px-12 wide:pt-10 tall:inset-x-4 tall:top-20 tall:max-h-[calc(100dvh-6rem)] sm:tall:inset-x-16 sm:tall:px-12 short:max-h-[calc(100dvh-4rem)] short:translate-y-[calc(-50%+1.4rem)] short:pt-4">
        <h1 id="history" className="mb-3 font-title text-5xl leading-none short:text-3xl">History</h1>
        {failed ? <p className="py-6 text-ivory/80">Your saved games could not be read. This can happen in a private window.</p>
          : games && !games.length ? <p className="py-6 text-ivory/80">No games yet. Every game you play is kept here, on this device.</p>
          : <ul className="-mx-3 min-h-24 overflow-y-auto [scrollbar-color:rgb(198_161_91/.45)_transparent] [scrollbar-width:thin]">{games?.map((g) => <Row key={g.record.id} {...g} />)}</ul>}
      </section>
    </main>
  )
}

type Entry = { record: GameRecord; state: GameState }
function Row({ record: game, state }: Entry) {
  const [who, how] = describeGame(state), turns = Math.ceil(state.moves.length / 2)
  return (
    <li className="border-b border-gold/25 last:border-0">
      <Link to={`/history/${game.id}`} className="flex min-h-16 justify-between gap-x-5 px-3 py-2.5 max-sm:flex-col sm:items-center transition-colors hover:bg-gold/10 focus-visible:outline-offset-[-2px]">
        <span>{who}<span className="block text-sm text-ivory/65">{when(game.savedAt)} · {turns} move{turns === 1 ? '' : 's'}</span></span>
        <span className={`text-base sm:text-right ${state.result ? 'text-ivory/85' : 'text-gold'}`}>{how}</span>
      </Link>
    </li>
  )
}
