import { useId } from 'react'
import { useSettings, type ThemeName } from '@/stores/settings'

const THEMES: [ThemeName, string][] = [['dusk', 'Dusk'], ['night', 'Night'], ['aurora', 'Aurora'], ['hall', 'Marble Hall']]

/* The four places to play in. The scene behind changes as soon as one is chosen. */
export function ThemeChoice({ className = '' }: { className?: string }) {
  const theme = useSettings((s) => s.theme), set = useSettings((s) => s.set), name = useId()
  return (
    <div role="radiogroup" aria-label="Theme" className={`grid grid-cols-4 gap-3 ${className}`}>
      {THEMES.map(([id, text]) => (
        <label key={id} className="group cursor-pointer">
          <input type="radio" name={name} checked={theme === id} onChange={() => set({ theme: id })} className="peer sr-only" />
          <img
            src={`${import.meta.env.BASE_URL}images/theme-${id}.webp`} alt="" width="288" height="168"
            className="h-14 w-full rounded-[2px] border border-transparent object-cover opacity-75 transition group-hover:opacity-100 peer-checked:border-gold peer-checked:opacity-100 peer-focus-visible:outline peer-focus-visible:outline-offset-4 peer-focus-visible:outline-gold short:h-10"
          />
          <span className="mt-1.5 block text-base leading-tight text-ivory/70 transition-colors group-hover:text-ivory peer-checked:text-ivory">{text}</span>
        </label>
      ))}
    </div>
  )
}
