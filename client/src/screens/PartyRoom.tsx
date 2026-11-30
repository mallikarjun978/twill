import {
  PARTY_ICON_EMOJI,
  PARTY_ICON_LABEL,
  PARTY_ICONS,
  PARTY_INFO,
  activePlayerId,
  partyScores,
  teamScores,
  type PartyAction,
  type PartyState,
} from '@twill/engine'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Coin } from '../components/Coin'
import { GameCatalog } from '../components/games/GameCatalog'
import { GameIcon } from '../components/games/GameIcons'
import { LettersBoard } from '../components/games/LettersBoard'
import { MemoryBoard } from '../components/games/MemoryBoard'
import { FriendsPanel } from '../components/games/FriendsPanel'
import { PartyChat } from '../components/games/PartyChat'
import { PlayerIcon } from '../components/games/PlayerIcon'
import { SnakesBoard } from '../components/games/SnakesBoard'
import { COLOR_HEX } from '../lib/colors'
import type { CatalogGameId } from '../lib/gameCatalog'
import { vibrateTurn } from '../lib/haptics'
import { partyInviteUrl, usePartyRoom, type PartySnapshotView } from '../lib/party'

const TEAM_NAME = ['A', 'B']

/**
 * Table palettes. Every play-again deals the next one, so no two rounds share
 * the same glow — the server only sends a counter, the colours live here.
 */
const THEMES = [
  { name: 'Aurora', glow: 'rgba(47,230,161,0.20)', edge: 'rgba(28,120,255,0.18)' },
  { name: 'Ember', glow: 'rgba(255,138,61,0.22)', edge: 'rgba(200,30,80,0.18)' },
  { name: 'Midnight', glow: 'rgba(120,110,255,0.22)', edge: 'rgba(20,40,120,0.22)' },
  { name: 'Lagoon', glow: 'rgba(40,200,220,0.22)', edge: 'rgba(30,80,180,0.20)' },
  { name: 'Rosewood', glow: 'rgba(255,110,170,0.20)', edge: 'rgba(120,20,80,0.22)' },
  { name: 'Citrus', glow: 'rgba(255,215,70,0.20)', edge: 'rgba(60,140,60,0.20)' },
] as const

export function PartyRoom() {
  const { code } = useParams<{ code: string }>()
  const { party, error, socket, session, joined } = usePartyRoom(code)
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const switching = useRef(false)

  // Switching games from the lobby opens a new room on the same socket; follow it.
  useEffect(() => {
    if (!socket) return
    const onUpdate = (next: PartySnapshotView | null) => {
      if (!switching.current || !next) return
      switching.current = false
      navigate(`/party/${next.code}`, { replace: true })
    }
    const onError = () => {
      switching.current = false
    }
    socket.on('party:update', onUpdate)
    socket.on('game:error', onError)
    return () => {
      socket.off('party:update', onUpdate)
      socket.off('game:error', onError)
    }
  }, [socket, navigate])

  // A code typed on the games page might belong to a TWILL table instead: hand
  // it to the room lobby, which looks up the original room map.
  const notAParty = Boolean(error && error.includes('No game with that code'))
  useEffect(() => {
    if (!notAParty || !code) return
    navigate(`/room/${code.trim().toUpperCase()}`, { replace: true })
  }, [notAParty, code, navigate])

  if (!code) return <Navigate to="/games" replace />

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(partyInviteUrl(code))
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard blocked: the code is on screen */
    }
  }

  const leave = () => {
    socket?.emit('party:leave')
    navigate('/games')
  }

  /** Opens another game from the lobby, freeing this seat first. */
  const switchGame = (id: CatalogGameId) => {
    if (!party || id === party.kind) return
    if (id === 'twill') {
      socket?.emit('party:leave')
      navigate('/games')
      return
    }
    switching.current = true
    socket?.emit('party:leave')
    socket?.emit('party:create', { kind: id })
  }

  if (!party) {
    return (
      <div className="panel mx-auto max-w-md p-8 text-center">
        <p className="text-sm text-slate-300">{error ?? (joined ? 'That table has closed.' : 'Taking a seat…')}</p>
        {error && (
          <Link to="/games" className="btn-ghost mt-4">
            Back to games
          </Link>
        )}
      </div>
    )
  }

  const info = PARTY_INFO[party.kind]
  const isHost = party.hostId === session?.playerId
  const sendChat = (text: string) => socket?.emit('party:chat', { text })
  const theme = THEMES[party.theme % THEMES.length]

  return (
    <div
      className="mx-auto max-w-6xl space-y-4 rounded-3xl p-3 sm:p-4"
      style={{
        background: `radial-gradient(1100px 620px at 12% -10%, ${theme.glow}, transparent 62%), radial-gradient(900px 520px at 92% 108%, ${theme.edge}, transparent 60%)`,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <GameIcon kind={party.kind} size={38} />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
              {info.players} · {party.options.difficulty === 'easy' ? 'easy board' : 'hard board'}
              {party.options.teams ? ' · teams' : ''}
            </p>
            <h1 className="font-display text-2xl font-black leading-tight">{info.name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-300 sm:inline">
            Round {party.round} · {theme.name}
          </span>
          <span className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 font-mono text-sm tracking-[0.25em] text-white">
            {party.code}
          </span>
          <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => void copyLink()}>
            {copied ? 'Link copied' : 'Invite link'}
          </button>
          <button type="button" className="btn-danger !px-3 !py-1.5 text-xs" onClick={leave}>
            Leave
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-crimson/40 bg-crimson/10 px-4 py-2 text-sm text-crimson">{error}</div>
      )}

      {!party.started ? (
        <Lobby
          party={party}
          isHost={isHost}
          sessionId={session?.playerId}
          socket={socket}
          onCopy={() => void copyLink()}
          copied={copied}
          onChat={sendChat}
          onSwitch={switchGame}
        />
      ) : (
        <GameTable party={party} sessionId={session?.playerId} socket={socket} onChat={sendChat} onLeave={leave} />
      )}
    </div>
  )
}

function Lobby({
  party,
  isHost,
  sessionId,
  socket,
  onCopy,
  copied,
  onChat,
  onSwitch,
}: {
  party: PartySnapshotView
  isHost: boolean
  sessionId?: string
  socket: ReturnType<typeof usePartyRoom>['socket']
  onCopy: () => void
  copied: boolean
  onChat: (text: string) => void
  onSwitch: (id: CatalogGameId) => void
}) {
  const info = PARTY_INFO[party.kind]
  const me = party.players.find((player) => player.id === sessionId)
  const seats = 6
  const teamsOn = party.options.teams
  const seated = party.players.length
  // Teams alternate around the table, so an odd count cannot be split evenly.
  const teamBlocked = teamsOn && seated % 2 !== 0

  return (
    <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-4">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">
              Table ({party.players.length}/{seats})
            </h2>
            <span className="chip">private room</span>
          </div>
          <p className="mt-1 text-sm text-slate-400">{info.tagline}</p>

          <ul className="mt-3 space-y-2">
            {party.players.map((player, index) => (
              <li
                key={player.id}
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5"
              >
                <PlayerIcon icon={player.icon} color={player.color} size={30} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                    {player.name}
                    {player.id === party.hostId && (
                      <span className="text-[9px] uppercase tracking-widest text-amber">host</span>
                    )}
                    {player.id === sessionId && (
                      <span className="text-[9px] uppercase tracking-widest text-slate-500">you</span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5 text-[11px] capitalize text-slate-500">
                    <Coin color={player.color} seat={index} size={12} glow={false} />
                    {player.color} coin
                    {player.bot ? ' · bot' : ''}
                    {teamsOn ? ` · Team ${TEAM_NAME[index % 2]}` : ''}
                    {player.connected ? '' : ' · disconnected'}
                  </p>
                </div>
                <span className="ml-auto text-[10px] uppercase tracking-widest text-emerald">seated</span>
              </li>
            ))}
            {Array.from({ length: Math.max(0, seats - party.players.length) }, (_, index) => (
              <li
                key={`empty-${index}`}
                className="flex items-center gap-2.5 rounded-xl border border-dashed border-white/10 px-3 py-2.5 text-xs text-slate-500"
              >
                <span className="grid h-[30px] w-[30px] place-items-center rounded-full border border-dashed border-white/20 text-[10px]">
                  +
                </span>
                Empty seat
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {isHost ? (
              <button
                type="button"
                className="btn-primary"
                disabled={seated < 2 || teamBlocked || !socket}
                onClick={() => socket?.emit('party:start')}
              >
                Start the game
              </button>
            ) : (
              <span className="text-xs text-slate-400">Waiting for the host to start.</span>
            )}
            <Link to="/games" className="btn-ghost">
              All games
            </Link>
          </div>
          {isHost && seated < 2 && (
            <p className="mt-2 text-xs text-slate-500">At least two players are needed to start.</p>
          )}
          {isHost && teamBlocked && (
            <p className="mt-2 text-xs text-amber">
              {seated} {seated === 1 ? 'player' : 'players'} at the table — a team game needs an even count. Add one
              more player, or switch to individual play below.
            </p>
          )}
        </section>

        <section className="panel space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Your icon</h2>
            <span className="text-[10px] uppercase tracking-widest text-slate-500">
              {me ? `${PARTY_ICON_LABEL[me.icon]} ${PARTY_ICON_EMOJI[me.icon]}` : 'choose one each'}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            No two players can hold the same icon — a taken icon is locked until that player swaps.
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {PARTY_ICONS.map((icon) => {
              const owner = party.players.find((player) => player.icon === icon)
              const mine = owner?.id === sessionId
              return (
                <button
                  key={icon}
                  type="button"
                  disabled={Boolean(owner) && !mine}
                  onClick={() => socket?.emit('party:icon', { icon })}
                  title={owner && !mine ? `${owner.name} has the ${PARTY_ICON_LABEL[icon]}` : PARTY_ICON_LABEL[icon]}
                  className={`grid aspect-square place-items-center rounded-xl border text-xl transition ${
                    mine
                      ? 'border-emerald/70 bg-emerald/15'
                      : owner
                        ? 'cursor-not-allowed border-white/5 bg-black/20 opacity-40'
                        : 'border-white/10 bg-white/[0.04] hover:border-white/30 active:scale-95'
                  }`}
                  aria-label={`Icon ${PARTY_ICON_LABEL[icon]}${owner && !mine ? ' (taken)' : ''}`}
                >
                  {PARTY_ICON_EMOJI[icon]}
                </button>
              )
            })}
          </div>
        </section>

        <Settings party={party} isHost={isHost} socket={socket} />

        <section className="panel space-y-2.5 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">All games</h2>
            <span className="text-[10px] uppercase tracking-widest text-slate-500">switch table</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Every game is listed here. Picking another one frees your seat at this table and opens a fresh private
            room you can invite the same friends to.
          </p>
          <GameCatalog
            compact
            current={party.kind}
            cta={(id) => (id === 'twill' ? 'Play TWILL' : 'Open here')}
            onPick={onSwitch}
          />
        </section>
      </div>

      <div className="space-y-4">
        <section className="panel space-y-2.5 p-5">
          <h2 className="font-display text-lg font-bold">Invite the group</h2>
          <p className="text-sm text-slate-400">Send this link — everyone who opens it takes the next free seat, up to six.</p>
          <button type="button" className="btn-primary w-full" onClick={onCopy}>
            {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          <p className="break-all rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-[11px] text-slate-400">
            {partyInviteUrl(party.code)}
          </p>
          <div className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
            <p className="text-[10px] uppercase tracking-widest text-slate-500">Or share the code</p>
            <p className="font-mono text-lg tracking-[0.35em] text-white">{party.code}</p>
          </div>
        </section>

        <FriendsPanel roomCode={party.code} kind="party" />

        <PartyChat
          chat={party.chat}
          players={party.players}
          sessionId={sessionId}
          connected={Boolean(socket)}
          onSend={onChat}
        />
      </div>
    </div>
  )
}

function Settings({
  party,
  isHost,
  socket,
}: {
  party: PartySnapshotView
  isHost: boolean
  socket: ReturnType<typeof usePartyRoom>['socket']
}) {
  const disabled = !isHost
  return (
    <section className="panel space-y-3 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Room settings</h2>
        <span className="text-[10px] uppercase tracking-widest text-slate-500">
          {isHost ? 'host only' : 'set by the host'}
        </span>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Board</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {(['easy', 'hard'] as const).map((level) => {
            const active = party.options.difficulty === level
            return (
              <button
                key={level}
                type="button"
                disabled={disabled}
                onClick={() => socket?.emit('party:settings', { difficulty: level })}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  active ? 'border-emerald/60 bg-emerald/10' : 'border-white/10 bg-black/20'
                } ${disabled ? 'opacity-70' : 'hover:border-white/30'}`}
              >
                <span className="block text-sm font-semibold capitalize text-white">{level}</span>
                <span className="text-[11px] text-slate-400">
                  {level === 'easy'
                    ? party.kind === 'snakes'
                      ? 'fewer snakes'
                      : party.kind === 'letters'
                        ? 'short words, first letter free'
                        : '8 pairs'
                    : party.kind === 'snakes'
                      ? 'all snakes, exact 100'
                      : party.kind === 'letters'
                        ? 'long words'
                        : '15 pairs'}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">How you play</p>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {([false, true] as const).map((teams) => {
            const active = party.options.teams === teams
            return (
              <button
                key={String(teams)}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => socket?.emit('party:settings', { teams })}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  active ? 'border-emerald/60 bg-emerald/10' : 'border-white/10 bg-black/20'
                } ${disabled ? 'opacity-70' : 'hover:border-white/30'}`}
              >
                <span className="block text-sm font-semibold text-white">
                  {teams ? 'Team game' : 'Individual play'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {teams ? 'seats alternate A/B' : 'everyone for themselves'}
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-slate-400">
          {party.options.teams
            ? party.players.length % 2 === 0
              ? `Teams A and B · ${party.players.length} seated — even table, ready to start.`
              : `Teams A and B · ${party.players.length} seated — a team game needs an even number to start.`
            : 'Individual play — everyone keeps their own score.'}
        </p>
      </div>
    </section>
  )
}

function GameTable({
  party,
  sessionId,
  socket,
  onChat,
  onLeave,
}: {
  party: PartySnapshotView
  sessionId?: string
  socket: ReturnType<typeof usePartyRoom>['socket']
  onChat: (text: string) => void
  onLeave: () => void
}) {
  const state = party.state as PartyState | null
  const lastTurn = useRef<string | null>(null)

  const activeId = state ? activePlayerId(state) : ''
  useEffect(() => {
    if (!state || state.finished) return
    const key = `${state.turnNumber}:${activeId}`
    if (activeId === sessionId && lastTurn.current !== key) {
      lastTurn.current = key
      vibrateTurn()
    }
  }, [state, activeId, sessionId])

  if (!state) return null
  const activePlayer = state.players[state.turn]
  const activeSeat = party.players.find((player) => player.id === activePlayer?.id)
  const canAct = activeId === sessionId && !state.finished
  const scores = partyScores(state)
  const totals = state.teams ? teamScores(state) : []
  const myIcon = party.players.find((player) => player.id === sessionId)?.icon

  const act = (action: PartyAction) => socket?.emit('party:action', { action })

  return (
    <div className="space-y-3">
      {/* Turn banner: icon, colour, coin and name of whoever plays now. */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${
          canAct
            ? 'border-emerald/60 bg-emerald/10 shadow-[0_0_28px_rgba(47,230,161,0.18)]'
            : 'border-white/10 bg-black/30'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {activeSeat && <PlayerIcon icon={activeSeat.icon} color={activeSeat.color} size={40} />}
          <div className="min-w-0">
            <p className="text-[9px] font-semibold uppercase tracking-[0.25em] text-slate-400">
              {state.finished ? 'Game over' : canAct ? 'Your turn' : 'Now playing'}
            </p>
            <p
              className="truncate font-display text-xl font-black leading-tight"
              style={{ color: activeSeat ? COLOR_HEX[activeSeat.color] : '#fff' }}
            >
              {activePlayer?.name ?? '—'}
              {state.teams ? (
                <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Team {TEAM_NAME[(activeSeat?.seat ?? 0) % 2]}
                </span>
              ) : null}
            </p>
          </div>
          {canAct && (
            <span className="ml-1 animate-pulse rounded-full bg-emerald px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-ink">
              your move
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {myIcon && (
            <span className="hidden items-center gap-1 rounded-full border border-white/10 px-2 py-1 text-[11px] text-slate-300 sm:flex">
              <PlayerIcon icon={myIcon} color={scores.find((entry) => entry.id === sessionId)?.color ?? 'emerald'} size={18} />
              you
            </span>
          )}
          <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>

      {/* Seat strip: every player, their icon and coin, with the turn marked. */}
      <div className="scroll-thin flex items-center gap-1.5 overflow-x-auto pb-1">
        {scores.map((entry) => {
          const isTurn = entry.id === activeId && !state.finished
          return (
            <div
              key={entry.id}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 ${
                isTurn ? 'border-emerald/60 bg-emerald/10' : 'border-white/10 bg-black/20'
              }`}
            >
              <PlayerIcon icon={entry.icon} color={entry.color} size={22} dim={!isTurn && !state.finished} />
              <span className="max-w-[86px] truncate text-[11px] font-semibold text-slate-200">{entry.name}</span>
              <Coin color={entry.color} seat={entry.seat} size={12} glow={false} />
              {state.teams && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                  {TEAM_NAME[entry.team]}
                </span>
              )}
              <span className="text-[10px] font-semibold text-white">{entry.detail}</span>
            </div>
          )
        })}
      </div>

      {state.finished && <ResultBanner state={state} socket={socket} round={party.round} />}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
        <section className="panel p-3">
          {state.kind === 'snakes' && (
            <SnakesBoard state={state} canRoll={canAct} onRoll={() => act({ type: 'snakes:roll' })} />
          )}
          {state.kind === 'letters' && (
            <LettersBoard state={state} canGuess={canAct} onGuess={(letter) => act({ type: 'letters:guess', letter })} />
          )}
          {state.kind === 'memory' && (
            <MemoryBoard state={state} canFlip={canAct} onFlip={(index) => act({ type: 'memory:flip', index })} />
          )}
        </section>

        <aside className="space-y-3">
          <section className="panel p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
                {state.teams ? 'Teams' : 'Standings'}
              </h2>
              <span className="text-[10px] text-slate-500">{state.players.length} seats</span>
            </div>

            {state.teams ? (
              <div className="mt-2 space-y-2">
                {totals.map((team) => (
                  <div key={team.team} className="rounded-xl border border-white/10 bg-black/20 p-2">
                    <p className="flex items-center justify-between text-xs font-bold text-white">
                      <span>Team {TEAM_NAME[team.team]}</span>
                      <span className="text-slate-300">{team.score}</span>
                    </p>
                    <ul className="mt-1 space-y-1">
                      {scores
                        .filter((entry) => entry.team === team.team)
                        .map((entry) => (
                          <li key={entry.id} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                            <PlayerIcon icon={entry.icon} color={entry.color} size={18} />
                            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                            <span className="font-semibold text-white">{entry.detail}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {scores.map((entry) => {
                  const isTurn = entry.id === activeId && !state.finished
                  return (
                    <li
                      key={entry.id}
                      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${
                        isTurn ? 'border-emerald/40 bg-emerald/10' : 'border-white/5 bg-black/20'
                      }`}
                    >
                      <PlayerIcon icon={entry.icon} color={entry.color} size={20} />
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-200">{entry.name}</span>
                      <span className="text-[11px] font-semibold text-white">{entry.detail}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <PartyChat
            chat={party.chat}
            players={party.players}
            sessionId={sessionId}
            connected={Boolean(socket)}
            onSend={onChat}
          />
        </aside>
      </div>
    </div>
  )
}

function ResultBanner({
  state,
  socket,
  round,
}: {
  state: PartyState
  socket: ReturnType<typeof usePartyRoom>['socket']
  round: number
}) {
  const winners = state.winners
    .map((id) => state.players.find((player) => player.id === id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player))
  const title =
    state.teams && winners.length > 0
      ? `Team ${TEAM_NAME[winners[0].team ?? 0]} wins`
      : `${winners.map((player) => player.name).join(' & ') || 'Nobody'} ${winners.length > 1 ? 'win' : 'wins'}!`

  return (
    <div className="panel border-emerald/30 bg-emerald/10 p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-emerald">Result</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h2 className="font-display text-2xl font-black">{title}</h2>
        {winners.map((player) => (
          <span key={player.id} className="flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2 py-0.5">
            <PlayerIcon icon={player.icon ?? 'fox'} color={player.color} size={18} />
            <span className="text-[11px] text-slate-200">{player.name}</span>
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn-primary !px-4 !py-2 text-sm" onClick={() => socket?.emit('party:again')}>
          Play again
        </button>
        <Link to="/games" className="btn-ghost !px-4 !py-2 text-sm">
          All games
        </Link>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        Anyone at the table can deal round {round + 1} — colours, animals and seats rotate every time, and there is no
        limit to how many rounds you play.
      </p>
    </div>
  )
}
