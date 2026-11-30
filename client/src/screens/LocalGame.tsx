import {
  COLORS,
  PARTY_ICONS,
  currentPlayer,
  finishedCount,
  partyScores,
  type Ability,
  type GameState,
  type PartyKind,
} from '@twill/engine'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Coin } from '../components/Coin'
import { DiceFace } from '../components/Dice'
import { GameTable } from '../components/GameTable'
import { CatalogIcon } from '../components/games/GameCatalog'
import { LettersBoard } from '../components/games/LettersBoard'
import { MemoryBoard } from '../components/games/MemoryBoard'
import { PlayerIcon } from '../components/games/PlayerIcon'
import { SnakesBoard } from '../components/games/SnakesBoard'
import { COLOR_HEX } from '../lib/colors'
import { GAME_CATALOG, type CatalogGameId } from '../lib/gameCatalog'
import { LOCAL_PLAYER_COUNT, useLocalParty } from '../lib/useLocalParty'
import { useLocalGame } from '../lib/useLocalGame'

/**
 * Local page: everything runs on this device. Four human seats, no bots, and
 * no server — the picker lists every game, and each match deals four players.
 */
export function LocalGame() {
  const [choice, setChoice] = useState<CatalogGameId | null>(null)
  if (!choice) return <LocalPicker onPick={setChoice} />
  if (choice === 'twill') return <LocalTwill onBack={() => setChoice(null)} />
  return <LocalParty kind={choice} onBack={() => setChoice(null)} />
}

function LocalPicker({ onPick }: { onPick: (id: CatalogGameId) => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-4xl font-black">Local · offline</h1>
        <p className="mt-2 text-sm text-slate-400">
          Four people, one device, no internet. Every game is here, all four seats are human and nothing is filled
          with bots — pass the device when the turn changes.
        </p>
      </div>

      <section className="panel space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">The table</h2>
          <span className="chip">4 players · 4 dice</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: LOCAL_PLAYER_COUNT }, (_, index) => (
            <div
              key={index}
              className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-2 py-3"
            >
              <DiceFace value={index + 1} accent={COLOR_HEX[COLORS[index]]} size={40} />
              <span className="text-[11px] font-semibold" style={{ color: COLOR_HEX[COLORS[index]] }}>
                Player {index + 1}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">
          Each player rolls their own die on this screen — one die per seat, never a shared die.
        </p>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {GAME_CATALOG.map((game) => (
          <button
            key={game.id}
            type="button"
            onClick={() => onPick(game.id)}
            className="panel flex h-full flex-col gap-3 p-4 text-left transition hover:border-white/25 active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <CatalogIcon id={game.id} size={40} />
              <span className="min-w-0">
                <span className="block truncate font-display text-base font-bold text-white">{game.name}</span>
                <span className="block text-[10px] uppercase tracking-widest text-slate-500">
                  4 players · offline · no bots
                </span>
              </span>
            </span>
            <span className="text-[11px] leading-snug text-slate-400">{game.tagline}</span>
            <span className="mt-auto text-[11px] font-semibold" style={{ color: game.accent }}>
              Start a local match <span aria-hidden>→</span>
            </span>
          </button>
        ))}
      </div>

      <p className="text-center text-xs text-slate-500">
        Looking for friends or AI rivals?{' '}
        <Link to="/games" className="underline">
          Open the games page
        </Link>
        .
      </p>
    </div>
  )
}

function LocalParty({ kind, onBack }: { kind: PartyKind; onBack: () => void }) {
  const { state, error, setError, act, restart } = useLocalParty(kind)
  const active = state.players[state.turn]
  const winners = state.winners
    .map((id) => state.players.find((player) => player.id === id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player))
  const scores = partyScores(state)
  const info = GAME_CATALOG.find((game) => game.id === kind)
  // The last roll stays on the seat that made it, even after the turn moves on.
  const rollerId = state.kind === 'snakes' ? state.lastMove?.seatId : undefined

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {info && <CatalogIcon id={kind} size={34} />}
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
              local · 4 players · no bots
            </p>
            <h1 className="font-display text-2xl font-black leading-tight">{info?.name}</h1>
          </div>
        </div>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={onBack}>
          Change game
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/30 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {active && (
            <PlayerIcon
              icon={active.icon ?? PARTY_ICONS[state.turn % PARTY_ICONS.length]}
              color={active.color}
              size={36}
            />
          )}
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase tracking-[0.25em] text-slate-400">
              {state.finished ? 'Game over' : 'Pass the device'}
            </p>
            <p
              className="truncate font-display text-xl font-black leading-tight"
              style={{ color: active ? COLOR_HEX[active.color] : '#fff' }}
            >
              {state.finished ? 'Table complete' : `${active?.name ?? 'Player'} to play`}
            </p>
          </div>
        </div>
        <span className="text-[11px] text-slate-400">turn {state.turnNumber}</span>
      </div>

      {/* Four seats, and for the dice board one die per player. */}
      <div className="scroll-thin flex gap-2 overflow-x-auto pb-1">
        {scores.map((entry) => {
          const isTurn = entry.id === active?.id && !state.finished
          return (
            <div
              key={entry.id}
              className={`flex min-w-[132px] flex-1 items-center gap-2 rounded-xl border px-2.5 py-2 ${
                isTurn ? 'border-emerald/60 bg-emerald/10' : 'border-white/10 bg-black/25'
              }`}
            >
              {state.kind === 'snakes' ? (
                <DiceFace
                  value={entry.id === rollerId ? state.dice : null}
                  accent={COLOR_HEX[entry.color]}
                  size={32}
                />
              ) : (
                <PlayerIcon icon={entry.icon} color={entry.color} size={26} dim={!isTurn && !state.finished} />
              )}
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold" style={{ color: COLOR_HEX[entry.color] }}>
                  {entry.name}
                </p>
                <p className="text-[10px] text-slate-400">{entry.detail}</p>
              </div>
            </div>
          )
        })}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-crimson/40 bg-crimson/10 px-3 py-2 text-xs text-crimson">
          <span>{error}</span>
          <button type="button" className="underline" onClick={() => setError(null)}>
            dismiss
          </button>
        </div>
      )}

      <section className="panel p-3">
        {state.kind === 'snakes' && (
          <SnakesBoard state={state} canRoll={!state.finished} onRoll={() => act({ type: 'snakes:roll' })} />
        )}
        {state.kind === 'letters' && (
          <LettersBoard
            state={state}
            canGuess={!state.finished}
            onGuess={(letter) => act({ type: 'letters:guess', letter })}
          />
        )}
        {state.kind === 'memory' && (
          <MemoryBoard
            state={state}
            canFlip={!state.finished}
            onFlip={(index) => act({ type: 'memory:flip', index })}
          />
        )}
      </section>

      {state.finished && (
        <div className="panel border-emerald/30 bg-emerald/10 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-emerald">Result</p>
          <h2 className="mt-1 font-display text-2xl font-black">
            {winners.length > 0
              ? `${winners.map((player) => player.name).join(' & ')} ${winners.length > 1 ? 'win' : 'wins'}!`
              : 'Nobody won'}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={restart}>
              Play again
            </button>
            <button type="button" className="btn-ghost" onClick={onBack}>
              Change game
            </button>
            <Link to="/games" className="btn-ghost">
              All games
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

function LocalTwill({ onBack }: { onBack: () => void }) {
  const config = useMemo(() => ({ humans: LOCAL_PLAYER_COUNT, bots: 0, difficulty: 'normal' as const }), [])
  const { state, error, setError, roll, move, ability, restart } = useLocalGame(config)
  const current = currentPlayer(state)

  return (
    <GameTable
      state={state}
      meId={current.id}
      canAct={state.phase !== 'finished'}
      onRoll={roll}
      onMove={move}
      onAbility={(kind: Ability, pieceId?: string) => ability(kind, pieceId)}
      onLeave={onBack}
      roomLabel="local"
      error={error}
      onDismissError={() => setError(null)}
      seatBar={<TwillSeats state={state} />}
      footerActions={
        <button type="button" className="btn-ghost" onClick={restart}>
          Rematch
        </button>
      }
    />
  )
}

/** One die per seat for the hot-seat TWILL table. */
function TwillSeats({ state }: { state: GameState }) {
  const active = currentPlayer(state)
  return (
    <div className="scroll-thin flex items-center gap-2 overflow-x-auto">
      {state.players.map((player, seat) => {
        const isTurn = player.id === active.id && state.phase !== 'finished'
        return (
          <div
            key={player.id}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 ${
              isTurn ? 'border-emerald/60 bg-emerald/10' : 'border-white/10 bg-black/25'
            }`}
          >
            <DiceFace value={isTurn ? state.dice : null} accent={COLOR_HEX[player.color]} size={28} />
            <Coin color={player.color} seat={seat} size={14} glow={false} />
            <span className="max-w-[86px] truncate text-[11px] font-semibold" style={{ color: COLOR_HEX[player.color] }}>
              {player.name}
            </span>
            <span className="text-[10px] text-slate-400">{finishedCount(state, player.id)}/3</span>
          </div>
        )
      })}
    </div>
  )
}
