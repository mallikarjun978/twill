import { LADDERS, PARTY_ICON_EMOJI, PARTY_ICONS, SNAKES_LAST_CELL, snakesFor, type SnakesState } from '@twill/engine'
import { COLOR_HEX } from '../../lib/colors'
import { DiceFace } from '../Dice'

function cellNumbers(): number[][] {
  // Board is drawn top row first; row 0 is the bottom row (cells 1-10).
  const rows: number[][] = []
  for (let row = 9; row >= 0; row -= 1) {
    const cells = Array.from({ length: 10 }, (_, index) => row * 10 + index + 1)
    rows.push(row % 2 === 0 ? cells : [...cells].reverse())
  }
  return rows
}

const ROWS = cellNumbers()

export function SnakesBoard({
  state,
  canRoll,
  onRoll,
}: {
  state: SnakesState
  canRoll: boolean
  onRoll: () => void
}) {
  const active = state.players[state.turn]
  const accent = active ? COLOR_HEX[active.color] : '#2fe6a1'
  const boardSnakes = snakesFor(state.difficulty)
  const iconFor = (id: string) => {
    const index = state.players.findIndex((player) => player.id === id)
    return PARTY_ICON_EMOJI[state.players[index]?.icon ?? PARTY_ICONS[index % PARTY_ICONS.length]]
  }
  const tokensAt = (cell: number) => state.seats.filter((seat) => seat.pos === cell)
  const waiting = state.seats.filter((seat) => seat.pos === 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
            {state.finished ? 'Board complete' : 'On the board'}
          </p>
          <p className="mt-0.5 text-sm font-semibold" style={{ color: accent }}>
            {state.finished
              ? `${state.players.find((player) => player.id === state.winners[0])?.name ?? 'Someone'} reached 100`
              : canRoll
                ? 'Your turn — roll the die'
                : `${active?.name ?? 'Player'} is rolling`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {state.dice !== null && (
            <span className="text-[10px] uppercase tracking-widest text-slate-500">last roll</span>
          )}
          <DiceFace value={state.dice} accent={accent} size={46} />
          <button type="button" className="btn-primary !px-4 !py-2 text-sm" disabled={!canRoll} onClick={onRoll}>
            Roll
          </button>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[600px] rounded-2xl border border-white/10 bg-black/40 p-2">
        <div className="grid grid-cols-10 gap-[3px]">
          {ROWS.flat().map((cell) => {
            const ladder = LADDERS[cell]
            const snake = boardSnakes[cell]
            const tokens = tokensAt(cell)
            return (
              <div
                key={cell}
                className={`relative flex aspect-square flex-col justify-between rounded-[6px] p-[3px] ${
                  ladder !== undefined
                    ? 'bg-emerald/10 ring-1 ring-emerald/30'
                    : snake !== undefined
                      ? 'bg-crimson/10 ring-1 ring-crimson/30'
                      : cell === SNAKES_LAST_CELL
                        ? 'bg-amber/20 ring-1 ring-amber/40'
                        : 'bg-white/[0.04]'
                }`}
              >
                <span className="text-[8px] font-semibold leading-none text-slate-500">{cell}</span>
                {(ladder !== undefined || snake !== undefined) && (
                  <span
                    className={`text-[7px] font-bold leading-none ${ladder !== undefined ? 'text-emerald' : 'text-crimson'}`}
                  >
                    {ladder !== undefined ? `↑${ladder}` : `↓${snake}`}
                  </span>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-[2px]">
                  {tokens.map((seat) => {
                    const player = state.players.find((entry) => entry.id === seat.id)
                    const color = player ? COLOR_HEX[player.color] : '#ffffff'
                    return (
                      <span
                        key={seat.id}
                        title={`${player?.name ?? 'Player'} · ${seat.pos}`}
                        className="grid h-[13px] w-[13px] place-items-center rounded-full text-[8px] leading-none"
                        style={{ background: `${color}33`, border: `1px solid ${color}`, boxShadow: `0 0 5px ${color}` }}
                      >
                        {iconFor(seat.id)}
                      </span>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2">
        <span className="text-[10px] uppercase tracking-widest text-slate-500">Start</span>
        {waiting.length === 0 ? (
          <span className="text-xs text-slate-500">Everyone has rolled out.</span>
        ) : (
          waiting.map((seat) => {
            const player = state.players.find((entry) => entry.id === seat.id)
            const color = player ? COLOR_HEX[player.color] : '#ffffff'
            return (
              <span key={seat.id} className="flex items-center gap-1.5 rounded-full border border-white/10 px-2 py-0.5">
                <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                <span className="text-[11px] text-slate-300">{player?.name}</span>
              </span>
            )
          })
        )}
      </div>
    </div>
  )
}
