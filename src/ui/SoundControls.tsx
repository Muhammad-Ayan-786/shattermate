import { SONGS } from '@/audio/music'
import { useSettings, type Track } from '@/stores/settings'
import { Choices, Slider } from './controls'
import { PlayIcon, StopIcon } from './icons'

const TRACKS: [Track, string][] = [['all', 'All in turn'], ...SONGS.map(({ id, title }): [Track, string] => [id, title])]
const percent = (v: number) => String(Math.round(v * 100))

export function EffectsSlider() {
  const { sound, set } = useSettings()
  return <Slider label="Sound effects" value={sound} shown={percent(sound)} change={(v) => set({ sound: v })} />
}
export function MusicSlider() {
  const { music, set } = useSettings()
  return <Slider label="Music volume" value={music} shown={percent(music)} change={(v) => set({ music: v })} />
}
export function MusicButton() {
  const { playing, music, set } = useSettings(), on = playing && music > 0
  return (
    <button type="button" onClick={() => set(on ? { playing: false } : { playing: true, music: music || .5 })} className="group flex min-h-11 items-center gap-3 text-ivory [&_svg]:size-4">
      <span className="grid size-9 place-items-center rounded-full border border-gold/60 text-gold transition-colors group-hover:bg-gold group-hover:text-obsidian">{on ? <StopIcon /> : <PlayIcon />}</span>
      <span>{on ? 'Stop music' : 'Play music'}</span>
    </button>
  )
}
export function TrackChoice({ className }: { className?: string }) {
  const { track, set } = useSettings()
  return <Choices label="Music" value={track} options={TRACKS} change={(t) => set({ track: t })} className={className} />
}
