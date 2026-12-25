import { BRAND } from '@/core/brand'

const picture = (name: string) => `${import.meta.env.BASE_URL}images/logo-${name}.webp`
const LAYER = 'absolute inset-0 size-full max-w-none'

/* The name in marble and gold, with a king of glass and a king of obsidian for its double T.
   `play`: the kings slide in from both sides and meet, and light runs over the letters. */
export function Logo({ className = '', play = false, width = '18rem' }: { className?: string; play?: boolean; width?: string }) {
  if (!play) return <img src={picture('640')} srcSet={`${picture('640')} 640w, ${picture('1840')} 1840w`} sizes={width} width="1840" height="305" alt={BRAND.name} className={`h-auto ${className}`} />
  return (
    <span role="img" aria-label={BRAND.name} className={`relative block aspect-[1840/305] ${className}`}>
      <img src={picture('letters')} alt="" fetchPriority="high" decoding="sync" className={`${LAYER} logo-letters`} />
      <span aria-hidden className={`${LAYER} logo-light`} style={{ maskImage: `url(${picture('letters')})` }}><span className="logo-beam" /></span>
      <img src={picture('left')} alt="" className={`${LAYER} logo-left`} />
      <img src={picture('right')} alt="" className={`${LAYER} logo-right`} />
      <span aria-hidden className="logo-spark absolute top-[42%] left-[36.200%] h-[90%] w-[15%] -translate-1/2" />
    </span>
  )
}
