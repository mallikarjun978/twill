import type { PartyKind } from '@twill/engine'

/**
 * One icon per game, drawn as inline SVG so every game is instantly
 * recognisable at any size: dice + ladder, a magnifier over a letter, two cards.
 */
export function GameIcon({ kind, size = 44 }: { kind: PartyKind; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    role: 'img' as const,
    'aria-label': `${kind} icon`,
  }

  if (kind === 'snakes') {
    return (
      <svg {...common}>
        <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1220" stroke="#1f2a3d" />
        {/* ladder */}
        <g stroke="#2fe6a1" strokeWidth="2.4" strokeLinecap="round">
          <path d="M13 37 L22 22" />
          <path d="M19 37 L28 22" />
          <path d="M15 33 L21.5 33" />
          <path d="M18 28 L24.5 28" />
          <path d="M21 23.5 L27.5 23.5" />
        </g>
        {/* die */}
        <rect x="27" y="26" width="15" height="15" rx="4" fill="#111c2d" stroke="#2fe6a1" strokeWidth="2" />
        <circle cx="31.5" cy="30.5" r="1.7" fill="#2fe6a1" />
        <circle cx="37.5" cy="36.5" r="1.7" fill="#2fe6a1" />
        <circle cx="34.5" cy="33.5" r="1.7" fill="#2fe6a1" />
      </svg>
    )
  }

  if (kind === 'letters') {
    return (
      <svg {...common}>
        <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1220" stroke="#1f2a3d" />
        <text x="19" y="31" textAnchor="middle" fontFamily="ui-sans-serif, system-ui" fontSize="21" fontWeight="800" fill="#3aa7ff">
          A
        </text>
        <g stroke="#3aa7ff" strokeWidth="2.6" fill="none">
          <circle cx="28.5" cy="26.5" r="9" />
          <path d="M35 33 L41 39" strokeLinecap="round" />
        </g>
      </svg>
    )
  }

  return (
    <svg {...common}>
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1220" stroke="#1f2a3d" />
      <g transform="rotate(-10 17 26)">
        <rect x="9" y="15" width="16" height="22" rx="3.5" fill="#111c2d" stroke="#ffb938" strokeWidth="2" />
        <path d="M13.5 21.5 L20.5 21.5 M13.5 26 L20.5 26 M13.5 30.5 L18 30.5" stroke="#ffb938" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <g transform="rotate(10 31 25)">
        <rect x="23" y="12" width="16" height="22" rx="3.5" fill="#141f33" stroke="#ffb938" strokeWidth="2" />
        <text x="31" y="27" textAnchor="middle" fontFamily="ui-sans-serif, system-ui" fontSize="13" fontWeight="800" fill="#ffb938">
          ★
        </text>
      </g>
    </svg>
  )
}
