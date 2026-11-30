import type { MemoryState } from '@twill/engine'
import { COLOR_HEX } from '../../lib/colors'

export function MemoryBoard({
  state,
  canFlip,
  onFlip,
}: {
  state: MemoryState
  canFlip: boolean
  onFlip: (index: number) => void
}) {
  const active = state.players[state.turn]
  const accent = active ? COLOR_HEX[active.color] : '#ffb938'
  const faceUp = (index: number) =>
    state.flipped.includes(index) || state.peek.includes(index) || state.matched.includes(index)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
            {state.finished ? 'Table cleared' : 'Find the pairs'}
          </p>
          <p className="mt-0.5 text-sm font-semibold" style={{ color: accent }}>
            {state.finished
              ? 'Every pair is found'
              : canFlip
                ? state.flipped.length === 1
                  ? 'One card up — pick its pair'
                  : 'Your turn — flip two cards'
                : `${active?.name ?? 'Player'} is flipping`}
          </p>
        </div>
        <span className="text-xs text-slate-400">
          <span className="font-semibold text-amber">{state.matched.length / 2}</span> / {state.pairs} pairs
        </span>
      </div>

      <div className="mx-auto grid w-full max-w-2xl grid-cols-4 gap-2 sm:grid-cols-6">
        {state.cards.map((card, index) => {
          const open = faceUp(index)
          const matched = state.matched.includes(index)
          const peeking = state.peek.includes(index)
          return (
            <button
              key={card.id}
              type="button"
              aria-label={open ? `Card ${card.symbol}` : 'Hidden card'}
              disabled={matched || open || !canFlip}
              onClick={() => onFlip(index)}
              className={`grid aspect-square place-items-center rounded-xl border text-2xl transition sm:text-3xl ${
                matched
                  ? 'border-emerald/40 bg-emerald/15 text-emerald'
                  : open
                    ? peeking
                      ? 'border-crimson/50 bg-crimson/15 text-white'
                      : 'border-amber/50 bg-amber/15 text-white'
                    : 'border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] text-slate-600 hover:border-amber/40'
              }`}
            >
              {open ? <span className={matched ? 'opacity-70' : ''}>{card.symbol}</span> : <span className="text-sm">T</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
