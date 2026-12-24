import { useId } from 'react'
import { SONGS } from '@/audio/music'
import { useSettings, type Track } from '@/stores/settings'
import { Pick } from './Pick'

const CHOICES: { id: Track; title: string }[] = [{ id: 'all', title: 'All in turn' }, ...SONGS]

/* Opens a small panel with both volumes and the choice of music. Pressing anywhere else closes it. */
export function Volume() {
  const id = useId(), { sound, music, track, set } = useSettings()
  return (
    <>
      <Pick popoverTarget={id}>Sound</Pick>
      <div id={id} popover="auto" className="smoked pointer-events-auto fixed inset-auto bottom-30 left-1/2 m-0 max-h-[calc(100dvh-1rem)] w-76 -translate-x-1/2 overflow-y-auto px-7 py-5 text-ivory sm:bottom-20 [@media(max-height:480px)]:bottom-2">
        <Slider label="Effects" value={sound} change={(v) => set({ sound: v })} />
        <Slider label="Music" value={music} change={(v) => set({ music: v })} />
        <fieldset disabled={!music} className="mt-2 border-t border-gold/25 pt-2 disabled:opacity-40">
          <legend className="sr-only">Music</legend>
          {CHOICES.map(({ id: song, title }) => (
            <label key={song} className="group flex min-h-11 cursor-pointer items-center justify-between has-focus-visible:outline has-focus-visible:outline-gold">
              <input type="radio" name={`${id}-music`} checked={track === song} onChange={() => set({ track: song })} className="peer sr-only" />
              <span className="text-ivory/75 transition-colors group-hover:text-ivory peer-checked:text-ivory">{title}</span>
              <span className="h-px w-8 origin-right scale-x-0 bg-gold transition-transform peer-checked:scale-x-100" />
            </label>
          ))}
        </fieldset>
        <p className="mt-2 text-[13px] text-ivory/70">
          Music by <a className="underline decoration-gold/60 underline-offset-4" href="https://www.scottbuckley.com.au" target="_blank" rel="noreferrer">Scott Buckley</a>,{' '}
          <a className="underline decoration-gold/60 underline-offset-4" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        </p>
      </div>
    </>
  )
}

function Slider({ label, value, change }: { label: string; value: number; change: (v: number) => void }) {
  return (
    <label className="flex items-center gap-5">
      <span className="w-14">{label}</span>
      <input type="range" min="0" max="1" step=".05" value={value} onChange={(e) => change(+e.target.value)} className="h-11 min-w-0 flex-1 accent-gold" />
    </label>
  )
}
