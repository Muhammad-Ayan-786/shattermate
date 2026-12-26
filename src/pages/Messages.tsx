import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { hasBegun, PATIENCE } from '@/core/online'
import { decline, draw, leave, rematch, stopWaiting, useOnline } from '@/online/online'
import { usePlay } from '@/stores/game'
import { Action, Quiet } from '@/ui/controls'

const SHORT = 'min-h-11! px-5! text-base!'

/* What a player must know about the other one, or about their own line. One message at a time, the most important first. */
export function Messages() {
  const { line, room, until, cut, moved, news } = useOnline(), state = usePlay((s) => s.state), go = useNavigate()
  const over = !!state.result, begun = hasBegun(state.moves.length), friend = room!.friend
  const still = !over && line === 'on' && friend === 'here' && state.since === null && state.seats[state.turn] === 'friend'
  const [waited, setWaited] = useState(0), from = Math.max(moved, waited), tired = useAfter(still ? from + PATIENCE.still + 1000 : null)       // a second more, as the server's clock decides
  const fresh = !useAfter(news ? news.at + 4000 : null) && !!news

  const mine = cut === null ? null : cut + (begun ? PATIENCE.away : PATIENCE.beginning), late = useAfter(mine)
  let message: ReactNode = null
  if (!over && line !== 'on') {
    message = late && friend === 'here'
      ? <Ask title="The connection is still lost" text={`${begun ? 'The time to come back is over, so your friend has probably won.' : 'The time to come back is over, so the game was probably called off.'} This page keeps trying.`}><Quiet className={SHORT} onClick={() => { leave(); go('/play') }}>Main menu</Quiet></Ask>
      : <Count title="Reconnecting" text={friend !== 'here' ? 'The game waits for you.' : begun ? 'You lose if you are not back in time.' : 'The game is called off if you are not back in time.'} until={friend === 'here' ? mine : null} from={begun ? PATIENCE.away : PATIENCE.beginning} />
  } else if (!over && friend === 'away') {
    message = <Count title="Your friend lost the connection" text={begun ? 'You win if they are not back in time.' : 'The game is called off if they are not back in time.'} until={until} from={begun ? PATIENCE.away : PATIENCE.beginning} />
  } else if (over && room!.rematch === 'theirs') {
    message = <Ask title="Your friend wants a rematch"><Action className={SHORT} onClick={() => void rematch()}>Play again</Action></Ask>
  } else if (!over && room!.draw === 'theirs') {
    message = <Ask title="Your friend offers a draw"><Action className={SHORT} onClick={() => void draw()}>Accept</Action><Quiet className={SHORT} onClick={() => void decline()}>Decline</Quiet></Ask>
  } else if (still && tired) {
    message = <Ask title="Your friend has not moved for a while" text={begun ? 'You can keep waiting, or end the game and win.' : 'You can keep waiting, or close the game.'}><Action className={SHORT} onClick={() => void stopWaiting()}>End the game</Action><Quiet className={SHORT} onClick={() => setWaited(Date.now())}>Keep waiting</Quiet></Ask>
  } else if (fresh) message = <p key={news!.at} className="arrive smoked w-max max-w-full px-7 py-3 text-lg">{news!.text}</p>
  // on an upright screen it leaves room for the word Check
  const top = state.check && !over ? 'tall:top-[calc(max(1rem,env(safe-area-inset-top))+8.8rem)]' : 'tall:top-[calc(max(1rem,env(safe-area-inset-top))+5.2rem)]'
  return <div role="status" className={`absolute top-24 left-1/2 z-10 flex w-[min(27rem,calc(100vw-2rem))] -translate-x-1/2 justify-center ${top} short:top-14 short:w-[23rem]`}>{message}</div>
}

const Ask = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => (
  <div className="arrive smoked pointer-events-auto w-full px-6 py-4 text-center short:py-3">
    <h2 className="text-lg leading-snug font-medium short:text-base">{title}</h2>
    {text && <p className="mt-1 text-base leading-snug text-ivory/75">{text}</p>}
    <div className="mt-3.5 flex justify-center gap-2.5 short:mt-2">{children}</div>
  </div>
)

/* The seconds that are left, and a golden line that runs out with them. */
function Count({ title, text, until, from }: { title: string; text: string; until: number | null; from: number }) {
  const [, tick] = useState(0)
  useEffect(() => { if (until === null) return; const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t) }, [until])
  const left = until === null ? null : Math.max(0, until - Date.now()), seconds = Math.ceil((left ?? 0) / 1000)
  return (
    <div className="arrive smoked relative flex w-full items-center gap-5 overflow-hidden px-6 py-4 short:gap-3 short:px-4 short:py-2.5">
      <div className="min-w-0 flex-1"><h2 className="text-lg leading-snug font-medium short:text-base">{title}</h2><p className="mt-0.5 text-base leading-snug text-ivory/75 short:text-sm">{text}</p></div>
      {left !== null && (
        <>
          <span role="timer" aria-live="off" className="text-[2rem] leading-none font-light tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gold transition-transform duration-300 ease-linear" style={{ transform: `scaleX(${Math.min(1, left / from)})` }} />
        </>
      )}
    </div>
  )
}

/* True once that moment has come. */
function useAfter(at: number | null) {
  const [passed, setPassed] = useState<number | null>(null)
  useEffect(() => {
    if (at === null) return
    const t = setTimeout(() => setPassed(at), Math.max(0, at - Date.now()))
    return () => clearTimeout(t)
  }, [at])
  return at !== null && (passed === at || at <= Date.now())
}
