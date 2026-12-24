/* True when the player has asked their device for less motion. */
const wish = matchMedia('(prefers-reduced-motion: reduce)')
export const calm = () => wish.matches
