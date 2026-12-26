import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BRAND } from '@/core/brand'
import { describeLimit } from '@/core/clock'
import { Game } from '@/core/game'
import { readCode, showCode } from '@/core/online'
import { SIDE } from '@/core/words'
import { join, leave, rematch, useOnline, visit, type Trouble } from '@/online/online'
import { usePlay } from '@/stores/game'
import { PLAY_VIEW, useView } from '@/stores/view'
import { Action, Back, PANEL, Quiet } from '@/ui/controls'
import { GameMenu } from '@/ui/GameMenu'
import { Hud } from '@/ui/Hud'
import { PieceIcon } from '@/ui/icons'
import { Promotion } from '@/ui/Promotion'
import { Ending, useEnding } from './Ending'
import { Messages } from './Messages'
import { useBoardKeys } from './useBoardKeys'

export const TROUBLE: Record<Trouble, string> = {
  gone: 'This game is no longer here.',
  full: 'This game already has two players.',
  'moved-elsewhere': 'This game is open in another window.',
  'old-page': 'There is a newer version of the game. Please refresh the page.',
  'too-many': 'Too many tries. Please wait a few minutes.',
  busy: 'The server is full right now. Please try again later.',
  stopped: 'The server stopped, so this game has ended.',
  'called-off': 'Your friend left before the game began. Nobody has lost.',
  idle: 'Nobody moved for a long time, so the game was closed.',
  ended: 'This game ended while you were away.',
  'no-answer': 'The server does not answer. Please try again.',
}

/* One address for the whole evening: the invitation, the waiting room and the game itself. */
export function Room() {
  const code = readCode(useParams().code ?? ''), { room, offer, trouble, game } = useOnline(), known = useOnline((s) => s.code === code)
  useEffect(() => { if (code) void visit(code) }, [code])
  // an invitation that was only looked at is closed again; a seat is kept, also while Settings are open
  useEffect(() => () => { if (!useOnline.getState().room) leave() }, [])

  if (!code) return <Notice text="This is not a game code." />
  if (known && trouble) return <Notice text={TROUBLE[trouble]} again={trouble === 'moved-elsewhere' ? 'Play here' : trouble === 'no-answer' || trouble === 'too-many' ? 'Try again' : undefined} act={() => void visit(code)} />
  if (known && game) return <Play code={code} />
  return (
    <Hall>
      {known && room ? <Waiting code={code} /> : known && offer ? <Invited /> : <><h1 className={TITLE}>Connecting</h1><Connecting className="mt-3 text-ivory/75" /></>}
    </Hall>
  )
}
const TITLE = 'font-title text-[2.6rem] leading-none short:text-3xl'

/* The floating board at the start of a game, with one panel. */
function Hall({ children }: { children: ReactNode }) {
  useEffect(() => {
    usePlay.getState().leave()
    usePlay.getState().open(new Game('waiting'), 'online'); useView.getState().show('setup')
    return () => usePlay.getState().leave()
  }, [])
  return (
    <main className="absolute inset-0">
      <Back to="/play" onClick={leave}>Main menu</Back>
      <section className={PANEL}>
        {children}
      </section>
    </main>
  )
}

function Notice({ text, again, act }: { text: string; again?: string; act?: () => void }) {
  const go = useNavigate()
  return (
    <Hall>
      <div role="alert"><h1 className="font-title text-3xl leading-tight short:text-2xl">{text}</h1></div>
      <div className="mt-7 flex gap-3 short:mt-4">
        {again ? <Action className="flex-1 px-4!" onClick={act}>{again}</Action> : <Action className="flex-1 px-4!" onClick={() => { leave(); go('/online', { replace: true }) }}>New game</Action>}
        <Quiet onClick={() => { leave(); go('/play', { replace: true }) }}>Main menu</Quiet>
      </div>
    </Hall>
  )
}

/* A free server may have fallen asleep. After a few seconds that is said, so that waiting does not look like a fault. */
export function Connecting({ className = '', quiet = false }: { className?: string; quiet?: boolean }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t) }, [])
  return <p role="status" className={className}>{slow ? 'The server is waking up. The first visit can take a moment.' : quiet ? '' : 'One moment.'}</p>
}

function Invited() {
  const offer = useOnline((s) => s.offer)!, [busy, setBusy] = useState(false)
  return (
    <>
      <h1 className={TITLE}>Your friend invites you</h1>
      <div className="mt-7 flex items-center gap-5 short:mt-4">
        <PieceIcon kind="k" side={offer.side} className="h-16 w-10 short:h-11 short:w-7" />
        <p className="leading-relaxed">You play {SIDE[offer.side]}<span className="block text-base text-ivory/65">{describeLimit(offer.limit)}</span></p>
      </div>
      <Action className="mt-8 w-full disabled:opacity-70 short:mt-4" disabled={busy} onClick={() => { setBusy(true); void join().finally(() => setBusy(false)) }}>{busy ? 'Joining' : 'Join the game'}</Action>
    </>
  )
}

function Waiting({ code }: { code: string }) {
  const { side, limit } = useOnline((s) => s.room)!, link = `${location.origin}/online/${showCode(code)}`, [copied, setCopied] = useState(false)
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 2500); return () => clearTimeout(t) }, [copied])
  async function copy() {
    try { await navigator.clipboard.writeText(link) }
    catch {                                            // an address without https has no clipboard of its own
      const field = document.getElementById('link') as HTMLInputElement
      field.select()
      if (!document.execCommand('copy')) return        // it stays selected, to be copied by hand
    }
    setCopied(true)
  }
  const share = () => { navigator.share({ title: BRAND.name, text: 'Play chess with me', url: link }).catch(() => {}) }        // closing the list is not a fault
  return (
    <>
      <h1 className={TITLE}>Invite your friend</h1>
      <p className="mt-3 text-ivory/75">Send this link. The game begins when your friend joins.</p>
      <input id="link" readOnly aria-label="Link to the game" value={link} onFocus={(e) => e.target.select()} className="mt-6 min-h-13 w-full rounded-xl border border-ivory/15 bg-obsidian/50 px-4 text-base text-ivory/85 focus:border-gold focus:outline-none short:mt-3" />
      <div className="mt-3 flex gap-3">
        <Action className="flex-1 px-4!" onClick={() => void copy()}><span aria-live="polite">{copied ? 'Copied' : 'Copy the link'}</span></Action>
        {'share' in navigator && <Quiet onClick={share}>Share</Quiet>}
      </div>
      <dl className="mt-7 grid grid-cols-[auto_1fr] gap-x-7 gap-y-2.5 border-t border-ivory/12 pt-5 short:mt-4 short:gap-y-1 short:pt-3">
        <dt className="text-ivory/65">Code</dt><dd className="tracking-[.08em] tabular-nums">{showCode(code)}</dd>
        <dt className="text-ivory/65">You play</dt><dd>{SIDE[side]}</dd>
        <dt className="text-ivory/65">Clock</dt><dd>{describeLimit(limit)}</dd>
      </dl>
      <p role="status" className="mt-6 flex items-center gap-3 text-ivory/75 short:mt-3"><span aria-hidden className="size-1.5 rotate-45 bg-gold motion-safe:animate-[think_1.6s_ease-in-out_infinite]" />Waiting for your friend</p>
    </>
  )
}

/* Somebody who waits in another tab sees there that the friend has come. */
function useCall() {
  useEffect(() => {
    if (!document.hidden) return
    const title = document.title, seen = () => { if (!document.hidden) document.title = title }
    document.title = 'Your friend is here'
    document.addEventListener('visibilitychange', seen)
    return () => { document.title = title; document.removeEventListener('visibilitychange', seen) }
  }, [])
}

/* The game: each player on their own side of the board, and the camera stays there. */
function Play({ code }: { code: string }) {
  const { game, room, line } = useOnline(), spoken = usePlay((s) => s.spoken), id = usePlay((s) => s.state.id), side = room!.side
  const [menu, setMenu] = useState(false), [seen, setSeen] = useState<string | null>(null), ended = useEnding(), showEnd = ended && seen !== id, go = useNavigate()
  useEffect(() => {
    usePlay.getState().open(game!, 'online')
  }, [game])
  useEffect(() => {
    const { face, show } = useView.getState()
    face(side); show(PLAY_VIEW)
    return () => usePlay.getState().leave()
  }, [side, game!.id])
  useEffect(() => { usePlay.getState().hold(line !== 'on') }, [line, game])
  useEffect(() => { if (showEnd) useView.getState().show('end') }, [showEnd])
  useBoardKeys(useCallback(() => setMenu(true), []))
  useCall()
  // another game with the same friend, as long as the friend is there
  const { friend, rematch: asked } = room!, alone = line === 'off' || friend === 'gone'
  const again = () => { if (alone) { leave(); go('/online') } else void rematch() }
  const name = alone ? 'New game' : asked === 'yours' ? 'Waiting for your friend' : asked === 'theirs' ? 'Play again' : 'Rematch'
  const note = line === 'lost' ? 'Reconnecting' : friend === 'gone' ? (line === 'off' ? 'This room is closed' : game!.state.result?.kind === 'left' ? '' : 'Your friend has left') : asked === 'theirs' ? 'Your friend wants a rematch' : friend === 'away' ? 'Your friend is away' : ''
  return (
    <main className="pointer-events-none absolute inset-0">
      <h1 className="sr-only">{BRAND.name}</h1>
      {showEnd ? <Ending again={again} name={name} waiting={asked === 'yours' || line === 'lost'} note={note} look={() => { setSeen(id); useView.getState().show('seat') }} leave={leave} /> : <Hud swing={false} online onMenu={() => setMenu(true)} />}
      {!showEnd && <Messages />}
      <Promotion />
      <GameMenu open={menu} close={() => setMenu(false)} rematch={again} again={name} online={{ from: `/online/${showCode(code)}`, leave }} />
      <p className="sr-only" aria-live="polite">{spoken}</p>
    </main>
  )
}
