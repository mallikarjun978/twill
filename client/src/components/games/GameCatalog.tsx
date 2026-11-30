import { GAME_CATALOG, type CatalogGameId } from '../../lib/gameCatalog'
import { GameIcon } from './GameIcons'

/** TWILL's own mark: a four-colour ring with a die at its centre. */
export function TwillIcon({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="TWILL icon">
      <rect x="2" y="2" width="44" height="44" rx="12" fill="#0b1220" stroke="#1f2a3d" />
      <g fill="none" strokeWidth="4" strokeLinecap="round">
        <path d="M24 11 a13 13 0 0 1 13 13" stroke="#ff3d68" />
        <path d="M37 24 a13 13 0 0 1 -13 13" stroke="#3aa7ff" />
        <path d="M24 37 a13 13 0 0 1 -13 -13" stroke="#2fe6a1" />
        <path d="M11 24 a13 13 0 0 1 13 -13" stroke="#ffb938" />
      </g>
      <circle cx="24" cy="24" r="4" fill="#e2e8f0" />
    </svg>
  )
}

export function CatalogIcon({ id, size = 44 }: { id: CatalogGameId; size?: number }) {
  if (id === 'twill') return <TwillIcon size={size} />
  return <GameIcon kind={id} size={size} />
}

/**
 * The full game list, shared by the Play page and the private-room lobby so a
 * player can always see every game and open one from where they are.
 */
export function GameCatalog({
  onPick,
  cta,
  busy = null,
  current,
  title,
  hint,
  compact = false,
}: {
  onPick: (id: CatalogGameId) => void
  cta: (id: CatalogGameId) => string
  busy?: CatalogGameId | null
  current?: CatalogGameId
  title?: string
  hint?: string
  compact?: boolean
}) {
  return (
    <div className="space-y-2.5">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">{title}</h3>
          <span className="text-[10px] uppercase tracking-widest text-slate-500">{GAME_CATALOG.length} games</span>
        </div>
      )}
      {hint && <p className="text-xs leading-relaxed text-slate-400">{hint}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {GAME_CATALOG.map((game) => {
          const here = game.id === current
          const opening = busy === game.id
          return (
            <li key={game.id}>
              <button
                type="button"
                disabled={here || busy !== null}
                onClick={() => onPick(game.id)}
                aria-label={`${game.name} — ${here ? 'you are here' : cta(game.id)}`}
                className={`flex h-full w-full flex-col gap-2 rounded-xl border p-3 text-left transition ${
                  here
                    ? 'border-emerald/50 bg-emerald/10'
                    : 'border-white/10 bg-black/20 hover:border-white/30 active:scale-[0.99]'
                } disabled:cursor-not-allowed disabled:opacity-70`}
              >
                <span className="flex items-center gap-2">
                  <CatalogIcon id={game.id} size={compact ? 30 : 34} />
                  <span className="min-w-0">
                    <span className="block truncate font-display text-sm font-bold text-white">{game.name}</span>
                    <span className="block text-[10px] uppercase tracking-widest text-slate-500">{game.players}</span>
                  </span>
                </span>
                {!compact && <span className="text-[11px] leading-snug text-slate-400">{game.tagline}</span>}
                <span
                  className="mt-auto inline-flex items-center gap-1 text-[11px] font-semibold"
                  style={{ color: here ? '#94a3b8' : game.accent }}
                >
                  {here ? 'You are here' : opening ? 'Opening…' : cta(game.id)}
                  {!here && !opening && <span aria-hidden>→</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
