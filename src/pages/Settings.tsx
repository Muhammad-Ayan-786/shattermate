import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useSettings, type QualityName } from '@/stores/settings'
import { useView } from '@/stores/view'
import { Back, Choices, Switch } from '@/ui/controls'
import { ThemeChoice } from '@/ui/ThemeChoice'
import { EffectsSlider, MusicButton, MusicSlider, TrackChoice } from '@/ui/SoundControls'

const LEVELS: [QualityName | 'auto', string][] = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]

export function Settings() {
  const { quality, swing, dim, takebacks, set } = useSettings(), speed = useView((s) => s.speed), level = useView((s) => s.level)
  const from = (useLocation().state as { from?: string } | null)?.from === '/play/game' ? '/play/game' : '/play'
  useEffect(() => useView.getState().show('menu'), [])
  return (
    <main className="absolute inset-0 bg-obsidian/45">
      <Back to={from}>{from === '/play/game' ? 'Back to the game' : 'Back'}</Back>
      <section aria-labelledby="settings" className="smoked arrive absolute overflow-y-auto px-6 pt-7 pb-4 text-lg wide:top-1/2 wide:left-[7.5vw] wide:max-h-[calc(100dvh-9rem)] wide:w-[min(40rem,85vw)] wide:-translate-y-1/2 wide:px-12 wide:pt-10 tall:inset-x-4 tall:top-20 tall:max-h-[calc(100dvh-6rem)] sm:tall:inset-x-16 sm:tall:px-12 short:max-h-[calc(100dvh-4rem)] short:translate-y-[calc(-50%+1.4rem)] short:pt-4">
        <h1 id="settings" className="mb-3 font-title text-5xl leading-none short:text-3xl">Settings</h1>
        <Row name="Theme"><ThemeChoice className="w-full py-2 sm:w-96" /></Row>
        <Row name="Graphics quality" note={speed ? `${quality === 'auto' ? `${LEVELS.find(([q]) => q === level)![1]}, ` : ''}${speed.fps} frames a second now` : undefined}><Choices label="Graphics quality" value={quality} options={LEVELS} change={(q) => set({ quality: q })} /></Row>
        <Row name="Sound"><span className="flex w-full wide:w-72 sm:w-72"><EffectsSlider /></span></Row>
        <Row name="Music"><span className="flex w-full wide:w-72 sm:w-72"><MusicSlider /></span></Row>
        <Row name={<MusicButton />}><TrackChoice className="gap-x-5 text-base" /></Row>
        <Row name="Takebacks" note="Lets you undo a move against the computer"><Switch label="Takebacks" on={takebacks} change={(on) => set({ takebacks: on })} /></Row>
        <Row name="Camera swing" note="Two players: turns the board to whoever moves next"><Switch label="Camera swing" on={swing} change={(on) => set({ swing: on })} /></Row>
        <Row name="Dim between turns"><Switch label="Dim between turns" on={dim} disabled={!swing} change={(on) => set({ dim: on })} /></Row>
        <details className="text-base text-ivory/70">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center hover:text-ivory">Credits</summary>
          <p className="pb-3">
            Music: Skyward, Shadows and Dust and Aurora by{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://www.scottbuckley.com.au" target="_blank" rel="noreferrer">Scott Buckley</a>,{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Loudness evened.
          </p>
          <p className="pb-3">
            Computer opponent:{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">Stockfish 19</a>,{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href={`${import.meta.env.BASE_URL}engine/Copying.txt`} target="_blank" rel="noreferrer">GPL v3</a>,{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2" target="_blank" rel="noreferrer">source code</a>.
          </p>
          <p className="pb-3">
            Knight:{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://polyhaven.com/a/chess_set" target="_blank" rel="noreferrer">Riley Queen, Poly Haven</a>, CC0.
          </p>
          <p className="pb-3">
            Puzzles:{' '}
            <a className="underline decoration-gold/60 underline-offset-4" href="https://database.lichess.org" target="_blank" rel="noreferrer">Lichess</a>, CC0.
          </p>
        </details>
      </section>
    </main>
  )
}

function Row({ name, note, children }: { name: ReactNode; note?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-8 border-b border-gold/25 py-1.5">
      <div>{name}{note && <p className="text-sm text-ivory/65">{note}</p>}</div>
      {children}
    </div>
  )
}
