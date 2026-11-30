import {
  GOAL,
  RING_SIZE,
  currentPlayer,
  finishedCount,
  legalMoves,
  type Ability,
  type GameState,
  type Player,
  type PlayerStats,
} from '@twill/engine'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { COLOR_HEX, colorName } from '../lib/colors'
import { blip } from '../lib/sfx'
import { Board3D } from './Board3D'
import { Coin } from './Coin'
import { DiceFace, ThreadPips } from './Dice'

interface GameTableProps {
  state: GameState
  meId: string
  canAct: boolean
  onRoll: () => void
  onMove: (pieceId: string, to: number) => void
  onAbility: (ability: Ability, pieceId?: string) => void
  onLeave: () => void
  roomLabel?: string
  error?: string | null
  onDismissError?: () => void
  footerActions?: ReactNode
  /** Deals another match from the winner report; absent when there is nobody to ask. */
  onAgain?: () => void
  /** Extra strip under the header, used by the offline four-seat table. */
  seatBar?: ReactNode
}

const EMPTY_STATS: PlayerStats = {
  rolls: 0,
  rollTotal: 0,
  sixes: 0,
  moves: 0,
  captures: 0,
  lost: 0,
  threadsEarned: 0,
  threadsSpent: 0,
  dash: 0,
  shield: 0,
  shift: 0,
}

/** Some phones and locked-down browsers have no WebGL: the table must say so. */
function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function statsFor(state: GameState, playerId: string): PlayerStats {
  return state.stats?.[playerId] ?? EMPTY_STATS
}

function progressTotal(state: GameState, playerId: string): number {
  return state.pieces
    .filter((piece) => piece.playerId === playerId)
    .reduce((total, piece) => total + Math.max(0, piece.progress), 0)
}

export function GameTable({
  state,
  meId,
  canAct,
  onRoll,
  onMove,
  onAbility,
  onLeave,
  roomLabel,
  error,
  onDismissError,
  footerActions,
  seatBar,
  onAgain,
}: GameTableProps) {
  const current = currentPlayer(state)
  const me = state.players.find((p) => p.id === meId) ?? state.players[0]
  const [targeting, setTargeting] = useState<Ability | null>(null)
  const [reportOpen, setReportOpen] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [webgl] = useState(supportsWebGL)

  const legal = useMemo(
    () => (canAct && state.phase === 'move' ? legalMoves(state) : []),
    [state, canAct],
  )

  useEffect(() => {
    setTargeting(null)
  }, [state.seq])

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      // Browsers refuse fullscreen outside a user gesture or when blocked; the
      // table already fills the window, so this is only a nicety.
    }
  }

  const lastLog = state.log[state.log.length - 1]
  useEffect(() => {
    if (!lastLog) return
    if (lastLog.type === 'roll') blip('roll')
    else if (lastLog.type === 'win') blip('win')
    else if (lastLog.type === 'thread' || lastLog.type === 'capture') blip('thread')
    else if (lastLog.type === 'skip' || lastLog.type === 'burn') blip('error')
  }, [lastLog?.id])

  const myPieces = state.pieces.filter((p) => p.playerId === me.id)
  const onBoardPieces = myPieces.filter((p) => p.progress >= 0 && p.progress < GOAL)
  const rivalsOnRing = state.pieces.filter(
    (p) => p.playerId !== me.id && p.progress >= 0 && p.progress < RING_SIZE,
  )

  const canSpend = canAct && state.phase !== 'finished' && me.threads > 0 && !state.abilityUsed
  const movableIds = legal.map((m) => m.pieceId)
  const targetIds =
    targeting === 'shield'
      ? onBoardPieces.map((p) => p.id)
      : targeting === 'shift'
        ? rivalsOnRing.map((p) => p.id)
        : []

  const handleSelect = (pieceId: string) => {
    if (state.phase === 'finished') return
    const piece = state.pieces.find((p) => p.id === pieceId)
    if (!piece) return

    if (targeting === 'shield') {
      if (piece.playerId === me.id && piece.progress >= 0 && piece.progress < GOAL) {
        onAbility('shield', pieceId)
        setTargeting(null)
      }
      return
    }
    if (targeting === 'shift') {
      if (piece.playerId !== me.id && piece.progress >= 0 && piece.progress < RING_SIZE) {
        onAbility('shift', pieceId)
        setTargeting(null)
      }
      return
    }

    const move = legal.find((m) => m.pieceId === pieceId)
    if (move) onMove(pieceId, move.to)
  }

  const winner = state.winner ? state.players.find((p) => p.id === state.winner) : null
  const standings = useMemo(() => {
    const rank = (player: Player) => finishedCount(state, player.id) * 1000 + progressTotal(state, player.id)
    return [...state.players].sort((a, b) => rank(b) - rank(a))
  }, [state])

  const totalRolls = state.players.reduce((sum, p) => sum + statsFor(state, p.id).rolls, 0)
  const totalCuts = state.players.reduce((sum, p) => sum + statsFor(state, p.id).captures, 0)

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#070b14] text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/40 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="font-display text-sm font-black tracking-[0.3em] text-white">TWILL</span>
          {roomLabel && <span className="chip">{roomLabel === 'local' ? 'local' : `room ${roomLabel}`}</span>}
          <span className="chip">
            turn {state.turnNumber} ·{' '}
            {state.phase === 'finished' ? 'complete' : state.phase === 'roll' ? 'rolling' : 'moving'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <Coin color={current.color} seat={state.players.indexOf(current)} size={22} />
            <span className="font-semibold" style={{ color: COLOR_HEX[current.color] }}>
              {current.name}
            </span>
            <span className="text-slate-500">
              {state.phase === 'finished' ? 'finished' : canAct ? 'to act' : 'thinking'}
            </span>
          </div>
          <button
            type="button"
            className="btn-ghost !px-2.5 !py-1 text-xs"
            onClick={toggleFullscreen}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? 'Exit full screen' : 'Full screen'}
          </button>
          <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={onLeave}>
            Leave
          </button>
        </div>
      </header>

      {seatBar && <div className="shrink-0 border-b border-white/10 bg-black/30 px-2 py-1.5">{seatBar}</div>}

      {/* Mobile seat strip: every player's coin next to their name, always on screen. */}
      <div className="scroll-thin flex shrink-0 items-center gap-2 overflow-x-auto border-b border-white/10 bg-black/30 px-2 py-1.5 lg:hidden">
        {state.players.map((player, seat) => (
          <div
            key={player.id}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 ${
              player.id === current.id ? 'border-white/25 bg-white/10' : 'border-transparent bg-black/20'
            }`}
          >
            <Coin color={player.color} seat={seat} size={16} glow={false} />
            <span
              className="max-w-[74px] truncate text-[11px] font-semibold"
              style={{ color: COLOR_HEX[player.color] }}
            >
              {player.name}
            </span>
            <span className="text-[9px] text-slate-500">{finishedCount(state, player.id)}/3</span>
          </div>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto lg:overflow-hidden">
        <div className="grid gap-3 p-3 lg:h-full lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="relative h-[50vh] min-h-[300px] lg:h-full">
            {webgl ? (
              <Board3D
                state={state}
                movablePieceIds={movableIds}
                targetPieceIds={targetIds}
                onSelect={handleSelect}
              />
            ) : (
              <div className="absolute inset-0 overflow-y-auto rounded-2xl border border-white/10 bg-black/40 p-3">
                <p className="text-xs font-semibold text-amber">3D table not available on this browser.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  The match still runs — use the move buttons below, or open TWILL in Chrome, Edge or Safari for the
                  3D board.
                </p>
                <ul className="mt-2 space-y-1">
                  {state.players.map((player, seat) => (
                    <li key={player.id} className="flex items-center gap-2 text-[11px] text-slate-300">
                      <Coin color={player.color} seat={seat} size={16} glow={false} />
                      <span className="min-w-0 flex-1 truncate">{player.name}</span>
                      <span className="text-slate-500">
                        {finishedCount(state, player.id)}/3 home · {progressTotal(state, player.id)} steps
                      </span>
                    </li>
                  ))}
                </ul>
                {legal.length > 0 ? (
                  <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                    {legal.map((move) => (
                      <button
                        key={`${move.pieceId}-${move.to}`}
                        type="button"
                        className="btn-primary !px-3 !py-1.5 text-xs"
                        onClick={() => onMove(move.pieceId, move.to)}
                      >
                        Piece {Number(move.pieceId.split(':')[1]) + 1} → cell {move.to}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-[11px] text-slate-500">
                    {state.phase === 'roll' ? 'Roll the die to get a move.' : 'No legal moves right now.'}
                  </p>
                )}
              </div>
            )}

            {/* Mobile dice HUD: the die and the roll action stay on screen above the board. */}
            <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2 lg:hidden">
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 backdrop-blur">
                <Coin color={current.color} seat={state.players.indexOf(current)} size={16} glow={false} />
                <span
                  className="max-w-[110px] truncate text-[11px] font-semibold"
                  style={{ color: COLOR_HEX[current.color] }}
                >
                  {current.name}
                </span>
                <span className="text-[10px] text-slate-400">
                  {state.phase === 'finished'
                    ? 'finished'
                    : state.phase === 'roll'
                      ? canAct
                        ? 'tap to roll'
                        : 'waiting'
                      : 'tap a piece'}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-black/65 p-1.5 backdrop-blur">
                {state.dashBonus > 0 && (
                  <span className="text-[10px] font-semibold text-emerald">+{state.dashBonus}</span>
                )}
                <button
                  type="button"
                  className="rounded-xl transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={!canAct || state.phase !== 'roll'}
                  onClick={onRoll}
                  aria-label={state.phase === 'roll' ? 'Roll the die' : 'Die already rolled'}
                >
                  <DiceFace value={state.dice} accent={COLOR_HEX[current.color]} size={52} />
                </button>
              </div>
            </div>
          </div>

          <aside className="flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            <section className="panel hidden p-3 lg:block">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Die</p>
                  <p className="font-display text-2xl font-bold" style={{ color: COLOR_HEX[current.color] }}>
                    {state.dice ?? '—'}
                  </p>
                  {state.dashBonus > 0 && (
                    <p className="text-[11px] font-semibold text-emerald">dash +{state.dashBonus}</p>
                  )}
                </div>
                <DiceFace value={state.dice} accent={COLOR_HEX[current.color]} />
              </div>

              <button
                type="button"
                className="btn-primary mt-3 w-full"
                disabled={!canAct || state.phase !== 'roll'}
                onClick={onRoll}
              >
                {state.phase === 'roll' ? (canAct ? 'Roll the die' : 'Waiting for rival') : 'Rolled'}
              </button>

              <p className="mt-1.5 text-center text-[11px] text-slate-500">
                {legal.length > 0
                  ? 'Tap a highlighted piece to move it.'
                  : state.phase === 'roll'
                    ? 'Launch needs a 5 or a 6.'
                    : 'Exact roll required to enter the finish lane.'}
              </p>
            </section>

            <section className="panel p-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  THREADS · {me.threads}/3
                </p>
                <ThreadPips count={me.threads} />
              </div>

              <div className="mt-2 grid gap-1.5">
                <button
                  type="button"
                  className="btn-ghost justify-between !py-1.5 text-xs"
                  disabled={!canSpend || state.phase !== 'move'}
                  onClick={() => onAbility('dash')}
                  title="Spend 1 THREAD for +2 steps on this move"
                >
                  <span>THREAD DASH</span>
                  <span className="text-[10px] text-slate-400">+2 steps</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost justify-between !py-1.5 text-xs ${targeting === 'shield' ? '!border-emerald/60 !bg-emerald/10' : ''}`}
                  disabled={!canSpend || onBoardPieces.length === 0}
                  onClick={() => setTargeting((t) => (t === 'shield' ? null : 'shield'))}
                  title="Spend 1 THREAD to protect a piece until your next turn"
                >
                  <span>THREAD SHIELD</span>
                  <span className="text-[10px] text-slate-400">protect</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost justify-between !py-1.5 text-xs ${targeting === 'shift' ? '!border-ocean/60 !bg-ocean/10' : ''}`}
                  disabled={!canSpend || rivalsOnRing.length === 0}
                  onClick={() => setTargeting((t) => (t === 'shift' ? null : 'shift'))}
                  title="Spend 1 THREAD to push a rival three steps back"
                >
                  <span>THREAD SHIFT</span>
                  <span className="text-[10px] text-slate-400">push back 3</span>
                </button>
              </div>

              {targeting && (
                <p className="mt-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11px] text-slate-300">
                  {targeting === 'shield'
                    ? 'Select one of your pieces on the board.'
                    : 'Select a rival piece on the outer ring.'}
                </p>
              )}
            </section>

            <section className="panel p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Seats · {state.players.length}
              </p>
              <ul className="mt-2 space-y-1.5">
                {state.players.map((player, seat) => (
                  <li
                    key={player.id}
                    className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 ${
                      player.id === current.id ? 'bg-white/10' : 'bg-black/20'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Coin color={player.color} seat={seat} size={20} />
                      <span className="truncate text-xs font-semibold">{player.name}</span>
                      {player.isBot && <span className="chip !px-1.5 !py-0 !text-[9px]">bot</span>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[10px] text-slate-400">{finishedCount(state, player.id)}/3 home</span>
                      <ThreadPips count={player.threads} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel flex-1 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Log</p>
              <ul className="scroll-thin mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-[11px] text-slate-400">
                {[...state.log]
                  .slice(-40)
                  .reverse()
                  .map((entry) => {
                    const actor = entry.playerId ? state.players.find((p) => p.id === entry.playerId) : undefined
                    const seat = actor ? state.players.indexOf(actor) : -1
                    return (
                      <li key={entry.id} className="flex gap-2">
                        {actor ? (
                          <Coin color={actor.color} seat={seat} size={12} glow={false} className="mt-0.5 shrink-0" />
                        ) : (
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" />
                        )}
                        <span className={entry.type === 'win' ? 'font-semibold text-amber' : ''}>
                          {entry.message}
                        </span>
                      </li>
                    )
                  })}
              </ul>
            </section>
          </aside>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 border-t border-crimson/40 bg-crimson/10 px-4 py-2 text-xs text-crimson">
          <span>{error}</span>
          {onDismissError && (
            <button type="button" className="font-semibold underline" onClick={onDismissError}>
              dismiss
            </button>
          )}
        </div>
      )}

      {winner && reportOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-4 backdrop-blur-md">
          <div className="mx-auto w-full max-w-3xl space-y-4 py-6">
            <div className="panel p-6 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-400">Match report</p>
              <div className="mt-3 flex items-center justify-center gap-3">
                <Coin color={winner.color} seat={state.players.indexOf(winner)} size={40} />
                <h2 className="font-display text-4xl font-black" style={{ color: COLOR_HEX[winner.color] }}>
                  {winner.id === me.id ? 'You win' : `${winner.name} wins`}
                </h2>
              </div>
              <p className="mt-2 text-sm text-slate-400">
                {colorName(winner.color)} threaded all three pieces home on turn {state.turnNumber}.
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/10 bg-black/30 px-2 py-2">
                  <p className="font-display text-xl font-bold">{state.turnNumber}</p>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500">turns</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 px-2 py-2">
                  <p className="font-display text-xl font-bold">{totalRolls}</p>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500">rolls</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/30 px-2 py-2">
                  <p className="font-display text-xl font-bold">{totalCuts}</p>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500">cuts</p>
                </div>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <h3 className="font-display text-lg font-bold">Final standings</h3>
                <span className="chip">{state.players.length} seats</span>
              </div>
              <ul className="divide-y divide-white/5">
                {standings.map((player, place) => {
                  const stats = statsFor(state, player.id)
                  return (
                    <li key={player.id} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="w-5 text-xs font-bold text-slate-500">#{place + 1}</span>
                        <Coin color={player.color} seat={state.players.indexOf(player)} size={22} />
                        <span className="text-sm font-semibold">{player.name}</span>
                        {player.isBot && <span className="chip !px-1.5 !py-0 !text-[9px]">{player.difficulty}</span>}
                        {player.id === winner.id && <span className="chip !text-amber">winner</span>}
                        <span className="ml-auto text-xs text-slate-400">
                          {finishedCount(state, player.id)}/3 home · {stats.threadsEarned} THREAD earned
                        </span>
                      </div>

                      <dl className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] sm:grid-cols-6">
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Rolls</dt>
                          <dd className="font-semibold">{stats.rolls}</dd>
                        </div>
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Sixes</dt>
                          <dd className="font-semibold">{stats.sixes}</dd>
                        </div>
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Moves</dt>
                          <dd className="font-semibold">{stats.moves}</dd>
                        </div>
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Cuts</dt>
                          <dd className="font-semibold">{stats.captures}</dd>
                        </div>
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Cut back</dt>
                          <dd className="font-semibold">{stats.lost}</dd>
                        </div>
                        <div className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Threads</dt>
                          <dd className="font-semibold">
                            {stats.threadsEarned} / {stats.threadsSpent}
                          </dd>
                        </div>
                        <div className="col-span-3 rounded-lg bg-black/25 px-2 py-1.5 sm:col-span-6">
                          <dt className="text-[9px] uppercase tracking-wider text-slate-500">Abilities spent</dt>
                          <dd className="font-semibold">
                            dash {stats.dash} · shield {stats.shield} · shift {stats.shift}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  )
                })}
              </ul>
              <p className="px-4 py-2 text-[10px] text-slate-500">
                Threads column shows earned / spent. Pieces cut back were sent home by a rival.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" className="btn-ghost flex-1" onClick={() => setReportOpen(false)}>
                View the board
              </button>
              {footerActions}
              {onAgain && (
                <button
                  type="button"
                  className="btn-primary flex-1"
                  onClick={() => {
                    setReportOpen(false)
                    onAgain()
                  }}
                >
                  Play again
                </button>
              )}
              <button type="button" className="btn-ghost flex-1" onClick={onLeave}>
                Leave the table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
