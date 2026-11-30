import { Coin } from '../components/Coin'
import { FriendsPanel } from '../components/games/FriendsPanel'
import { useRoom } from '../lib/socket'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'

export function Lobby() {
  const { code } = useParams<{ code: string }>()
  const { room, error, setError, socket, session } = useRoom(code)
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)

  if (!code) return <Navigate to="/games" replace />

  if (!room) {
    return (
      <div className="panel mx-auto max-w-md p-8 text-center">
        <p className="text-sm text-slate-300">{error ?? 'Joining the room…'}</p>
        {error && (
          <Link to="/games" className="btn-ghost mt-4">
            Back to games
          </Link>
        )}
      </div>
    )
  }

  if (room.started) return <Navigate to={`/game/${room.code}`} replace />

  const isHost = room.hostId === session?.playerId
  const me = room.players.find((player) => player.id === session?.playerId)
  const humansReady = room.players.filter((player) => !player.isBot).every((player) => player.ready)
  const canStart = isHost && room.players.length >= 2 && humansReady

  const share = async () => {
    const url = `${window.location.origin}/room/${room.code}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setError(url)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Private table</p>
          <h1 className="font-display text-4xl font-black tracking-[0.2em]">{room.code}</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" onClick={share}>
            {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              socket?.emit('room:leave')
              navigate('/games')
            }}
          >
            Leave
          </button>
        </div>
      </div>

      <section className="panel p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Table ({room.players.length}/6)</h2>
          <span className="chip">{room.mode}</span>
        </div>

        <ul className="mt-4 space-y-2">
          {room.players.map((player, seat) => (
            <li key={player.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-4 py-3">
              <Coin color={player.color} seat={seat} size={26} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {player.name}
                  {player.id === room.hostId && <span className="ml-2 text-[10px] uppercase tracking-widest text-amber">host</span>}
                  {player.id === session?.playerId && <span className="ml-2 text-[10px] uppercase tracking-widest text-slate-500">you</span>}
                </p>
                <p className="text-xs capitalize text-slate-500">
                  {player.color}
                  {player.isBot ? ` · ${player.difficulty} bot` : player.connected ? '' : ' · disconnected'}
                </p>
              </div>
              <span className="ml-auto text-xs font-semibold">
                {player.isBot ? (
                  <span className="text-ocean">bot</span>
                ) : player.ready ? (
                  <span className="text-emerald">ready</span>
                ) : (
                  <span className="text-slate-500">waiting</span>
                )}
              </span>
              {isHost && player.isBot && (
                <button
                  type="button"
                  className="text-xs text-crimson underline"
                  onClick={() => socket?.emit('room:removeBot', { botId: player.id })}
                >
                  remove
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap gap-2">
          {me && !me.isBot && (
            <button
              type="button"
              className={me.ready ? 'btn-ghost' : 'btn-primary'}
              onClick={() => socket?.emit('room:ready', { ready: !me.ready })}
            >
              {me.ready ? 'Not ready' : 'I am ready'}
            </button>
          )}
          {isHost && room.players.length < 6 && (
            <button type="button" className="btn-ghost" onClick={() => socket?.emit('room:addBot', { difficulty: 'normal' })}>
              Add a bot
            </button>
          )}
          {isHost && (
            <button type="button" className="btn-primary ml-auto" disabled={!canStart} onClick={() => socket?.emit('room:start')}>
              Start match
            </button>
          )}
        </div>

        {!canStart && isHost && (
          <p className="mt-3 text-xs text-slate-500">
            {room.players.length < 2 ? 'Add a player or a bot to begin.' : 'Every human player must be ready.'}
          </p>
        )}
        {!isHost && <p className="mt-3 text-xs text-slate-500">Waiting for the host to start the match.</p>}

        {error && <p className="mt-3 text-xs text-crimson">{error}</p>}
      </section>

      <FriendsPanel roomCode={room.code} kind="twill" />

      <p className="text-center text-xs text-slate-500">
        Share the link — anyone who opens it joins this table until the match starts.
      </p>
    </div>
  )
}
