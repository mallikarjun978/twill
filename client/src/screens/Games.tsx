import type { Difficulty, PartyDifficulty } from '@twill/engine'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CatalogIcon } from '../components/games/GameCatalog'
import { GAME_CATALOG, type CatalogGameId } from '../lib/gameCatalog'
import type { PartySnapshotView } from '../lib/party'
import type { RoomSnapshotView } from '../lib/roomTypes'
import { useSocket } from '../lib/socket'

const twillLevels: Difficulty[] = ['beginner', 'normal', 'advanced', 'expert']
const partyLevels: PartyDifficulty[] = ['easy', 'hard']

type Pending = 'ai' | 'private' | null

export function Games() {
  const { socket, error } = useSocket()
  const navigate = useNavigate()
  const [selected, setSelected] = useState<CatalogGameId | null>(null)
  const [bots, setBots] = useState(2)
  const [twillDifficulty, setTwillDifficulty] = useState<Difficulty>('normal')
  const [partyDifficulty, setPartyDifficulty] = useState<PartyDifficulty>('easy')
  const [joinCode, setJoinCode] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const pendingRef = useRef<boolean | null>(false)

  useEffect(() => {
    if (!socket) return
    const onRoom = (room: RoomSnapshotView | null) => {
      if (!room || !pendingRef.current) return
      pendingRef.current = null
      setPending(null)
      navigate(room.started ? `/game/${room.code}` : `/room/${room.code}`)
    }
    const onParty = (party: PartySnapshotView | null) => {
      if (!party || !pendingRef.current) return
      pendingRef.current = null
      setPending(null)
      navigate(`/party/${party.code}`)
    }
    const onError = (payload: { message?: string }) => {
      pendingRef.current = null
      setPending(null)
      setLocalError(payload?.message ?? 'Could not open that table')
    }
    socket.on('room:update', onRoom)
    socket.on('party:update', onParty)
    socket.on('game:error', onError)
    return () => {
      socket.off('room:update', onRoom)
      socket.off('party:update', onParty)
      socket.off('game:error', onError)
    }
  }, [socket, navigate])

  const openWithAI = () => {
    if (!selected || !socket) return
    setLocalError(null)
    setPending('ai')
    pendingRef.current = true
    if (selected === 'twill') {
      socket.emit('room:create', { mode: 'solo', bots, difficulty: twillDifficulty })
    } else {
      socket.emit('party:create', { kind: selected, bots, difficulty: partyDifficulty })
    }
  }

  const openPrivate = () => {
    if (!selected || !socket) return
    setLocalError(null)
    setPending('private')
    pendingRef.current = true
    if (selected === 'twill') socket.emit('room:create', { mode: 'private' })
    else socket.emit('party:create', { kind: selected })
  }

  const join = () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length < 4) return
    navigate(`/party/${code}`)
  }

  const game = GAME_CATALOG.find((entry) => entry.id === selected) ?? null
  const isTwill = selected === 'twill'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-black">Games</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          Pick a game, then choose how you want to play it: a table full of AI rivals that starts at once, or a private
          room you share with friends.
        </p>
      </div>

      {(localError || error) && (
        <div className="rounded-xl border border-crimson/40 bg-crimson/10 px-4 py-2 text-sm text-crimson">
          {localError ?? error}
        </div>
      )}

      <section className="panel flex flex-wrap items-end gap-3 p-5">
        <div className="min-w-[210px] flex-1">
          <label htmlFor="partyCode" className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Have a game code?
          </label>
          <input
            id="partyCode"
            className="field mt-1.5 font-mono uppercase tracking-[0.3em]"
            maxLength={6}
            placeholder="ABC123"
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') join()
            }}
          />
        </div>
        <button type="button" className="btn-ghost" disabled={joinCode.length < 4} onClick={join}>
          Join a room
        </button>
        <Link to="/local" className="btn-ghost sm:ml-auto">
          Local — 4 players, offline
        </Link>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {GAME_CATALOG.map((entry) => {
          const here = entry.id === selected
          return (
            <button
              key={entry.id}
              type="button"
              aria-pressed={here}
              onClick={() => {
                setLocalError(null)
                setSelected(entry.id)
              }}
              className={`panel flex h-full flex-col gap-3 p-4 text-left transition ${
                here ? '!border-emerald/60 bg-emerald/[0.08]' : 'hover:border-white/25'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <CatalogIcon id={entry.id} size={40} />
                <span className="min-w-0">
                  <span className="block truncate font-display text-base font-bold text-white">{entry.name}</span>
                  <span className="block text-[10px] uppercase tracking-widest text-slate-500">{entry.players}</span>
                </span>
              </span>
              <span className="text-[11px] leading-snug text-slate-400">{entry.tagline}</span>
              <span className="mt-auto text-[11px] font-semibold" style={{ color: entry.accent }}>
                {here ? 'Choose a mode below' : 'Open'} <span aria-hidden>→</span>
              </span>
            </button>
          )
        })}
      </div>

      {game && (
        <section className="panel space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CatalogIcon id={game.id} size={38} />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">{game.players}</p>
                <h2 className="font-display text-2xl font-black leading-tight">{game.name}</h2>
              </div>
            </div>
            <button type="button" className="text-xs text-slate-400 underline" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Play with AI</h3>
                <span className="chip">no waiting</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                A private table that fills with bot rivals and starts immediately.
              </p>

              <div className="mt-3">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Rivals</span>
                <div className="mt-1.5 flex gap-2">
                  {[1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`flex-1 rounded-xl border px-2 py-2 text-sm font-semibold transition ${
                        bots === count
                          ? 'border-emerald/60 bg-emerald/15 text-emerald'
                          : 'border-white/10 bg-black/20 text-slate-300 hover:border-white/30'
                      }`}
                      onClick={() => setBots(count)}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                  {isTwill ? 'Difficulty' : 'Board'}
                </span>
                <div className={`mt-1.5 grid gap-2 ${isTwill ? 'grid-cols-2' : 'grid-cols-2'}`}>
                  {(isTwill ? twillLevels : partyLevels).map((level) => {
                    const active = isTwill ? twillDifficulty === level : partyDifficulty === level
                    return (
                      <button
                        key={level}
                        type="button"
                        className={`rounded-xl border px-3 py-2 text-sm font-semibold capitalize transition ${
                          active
                            ? 'border-ocean/60 bg-ocean/15 text-ocean'
                            : 'border-white/10 bg-black/20 text-slate-300 hover:border-white/30'
                        }`}
                        onClick={() => {
                          if (isTwill) setTwillDifficulty(level as Difficulty)
                          else setPartyDifficulty(level as PartyDifficulty)
                        }}
                      >
                        {level}
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                className="btn-primary mt-4 w-full"
                disabled={!socket || pending !== null}
                onClick={openWithAI}
              >
                {pending === 'ai' ? 'Starting…' : `Play ${game.name} with ${bots} ${bots === 1 ? 'rival' : 'rivals'}`}
              </button>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Private room</h3>
                <span className="chip">friends</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Open a table, send the code or link, and start when everyone is seated. Inside the room the host picks
                individual play or a team game.
              </p>
              <ul className="mt-3 space-y-1.5 text-[11px] text-slate-300">
                <li className="flex items-center gap-1.5">
                  <span className="text-emerald">✓</span> Up to six seats, one unique icon each
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="text-emerald">✓</span> Team game needs an even number of players
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="text-emerald">✓</span> Chat and emoji inside the room
                </li>
              </ul>
              <button
                type="button"
                className="btn-ghost mt-4 w-full"
                disabled={!socket || pending !== null}
                onClick={openPrivate}
              >
                {pending === 'private' ? 'Opening…' : 'Create a private room'}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Local · offline</h2>
          <p className="mt-1 text-xs text-slate-400">
            Four people, one device, no internet. Every game is there — four human seats and not a single bot.
          </p>
        </div>
        <Link to="/local" className="btn-primary shrink-0">
          Open local
        </Link>
      </section>
    </div>
  )
}
