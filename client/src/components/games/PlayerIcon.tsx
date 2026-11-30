import { PARTY_ICON_EMOJI, type PartyIcon } from '@twill/engine'
import { COLOR_HEX } from '../../lib/colors'
import type { Color } from '@twill/engine'

/** A player's unique icon inside their seat-colour ring. */
export function PlayerIcon({
  icon,
  color,
  size = 30,
  dim = false,
}: {
  icon: PartyIcon
  color: Color
  size?: number
  dim?: boolean
}) {
  const hex = COLOR_HEX[color]
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full border ${dim ? 'opacity-45' : ''}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.55,
        lineHeight: 1,
        borderColor: hex,
        background: `${hex}22`,
        boxShadow: `0 0 10px ${hex}44`,
      }}
    >
      {PARTY_ICON_EMOJI[icon]}
    </span>
  )
}
