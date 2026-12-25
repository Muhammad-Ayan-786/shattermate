import { useId } from 'react'
import { useSettings, type ThemeName } from '@/stores/settings'

const THEMES: [ThemeName, string][] = [['dusk', 'Dusk'], ['night', 'Night'], ['aurora', 'Aurora'], ['hall', 'Marble Hall']]

/* The four places to play in, side by side like tall windows. The one in use is open, one pointed at opens a little.
   The scene behind changes as soon as one is chosen. */
export function ThemeChoice({ className = '' }: { className?: string }) {
  const theme = useSettings((s) => s.theme), set = useSettings((s) => s.set), name = useId()
  return (
    <div role="radiogroup" aria-label="Theme" className={`flex h-34 gap-1.5 short:h-20 ${className}`}>
      {THEMES.map(([id, text]) => (
        <label
          key={id}
          className="group relative min-w-0 flex-1 cursor-pointer overflow-hidden rounded-lg border border-ivory/12 transition-[flex-grow,border-color] duration-500 ease-[cubic-bezier(.22,1,.36,1)] hover:grow-[1.35] hover:border-ivory/40 has-checked:grow-[3.4] has-checked:border-gold has-focus-visible:outline has-focus-visible:outline-offset-3 has-focus-visible:outline-gold motion-reduce:transition-none"
        >
          <input type="radio" name={name} checked={theme === id} onChange={() => set({ theme: id })} className="peer absolute inset-0 opacity-0" />
          <img src={`${import.meta.env.BASE_URL}images/theme-${id}.webp`} alt="" width="540" height="360" className="absolute inset-0 size-full object-cover opacity-70 transition-opacity duration-500 group-hover:opacity-95 peer-checked:opacity-100" />
          <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(11_11_13/.82),transparent_55%)]" />
          {/* upright in the narrow windows, level in the open one */}
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rotate-180 text-sm whitespace-nowrap text-ivory/85 transition-opacity duration-300 [writing-mode:vertical-rl] group-has-checked:opacity-0 short:hidden">{text}</span>
          <span aria-hidden className="absolute bottom-2.5 left-3.5 whitespace-nowrap opacity-0 transition-opacity duration-300 group-has-checked:opacity-100 group-has-checked:delay-200 short:bottom-1">{text}</span>
        </label>
      ))}
    </div>
  )
}
