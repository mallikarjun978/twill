import { COLOR_HEX } from '../lib/colors'
import type { Color } from '@twill/engine'

/**
 * Every seat owns one coin. Its metal is the seat colour and its face carries a
 * mark that stays the same for that seat all match, so six players stay readable
 * even when colours look alike on a small screen.
 */
export const COIN_EMBLEMS = ['dot', 'ring', 'triangle', 'diamond', 'hexagon', 'bars'] as const
export type CoinEmblem = (typeof COIN_EMBLEMS)[number]

export function emblemForSeat(seat: number): CoinEmblem {
  return COIN_EMBLEMS[((seat % COIN_EMBLEMS.length) + COIN_EMBLEMS.length) % COIN_EMBLEMS.length]
}

function EmblemMark({ emblem }: { emblem: CoinEmblem }) {
  const stroke = 'rgba(8,12,22,0.82)'
  switch (emblem) {
    case 'dot':
      return <circle cx="16" cy="16" r="4" fill={stroke} />
    case 'ring':
      return <circle cx="16" cy="16" r="5.2" fill="none" stroke={stroke} strokeWidth="2.2" />
    case 'triangle':
      return <path d="M16 10.2 L21.4 20.4 H10.6 Z" fill={stroke} />
    case 'diamond':
      return <path d="M16 9.6 L22 16 L16 22.4 L10 16 Z" fill={stroke} />
    case 'hexagon':
      return <path d="M16 9.4 L21.7 12.7 V19.3 L16 22.6 L10.3 19.3 V12.7 Z" fill={stroke} />
    case 'bars':
      return (
        <g fill={stroke}>
          <rect x="10.4" y="12.4" width="11.2" height="2.4" rx="1.2" />
          <rect x="10.4" y="17.2" width="11.2" height="2.4" rx="1.2" />
        </g>
      )
  }
}

export function Coin({
  color,
  seat,
  size = 28,
  glow = true,
  className = '',
}: {
  color: Color
  seat: number
  size?: number
  glow?: boolean
  className?: string
}) {
  const hex = COLOR_HEX[color]
  const id = `coin-${color}-${seat}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label={`${color} coin`}
      className={className}
      style={glow ? { filter: `drop-shadow(0 0 6px ${hex}66)` } : undefined}
    >
      <defs>
        <radialGradient id={id} cx="35%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="42%" stopColor={hex} stopOpacity="0.95" />
          <stop offset="100%" stopColor={hex} stopOpacity="0.65" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14.4" fill={hex} opacity="0.35" />
      <circle cx="16" cy="16" r="12.8" fill={`url(#${id})`} stroke={hex} strokeWidth="1.4" />
      <circle cx="16" cy="16" r="12.8" fill="none" stroke="#050810" strokeOpacity="0.25" strokeWidth="0.6" />
      <EmblemMark emblem={emblemForSeat(seat)} />
    </svg>
  )
}
