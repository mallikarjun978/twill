import { COLORS } from '@twill/engine'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Coin } from '../components/Coin'
import {
  friendColor,
  lastSeenLabel,
  presenceLabel,
  useFriends,
  type FriendRequestView,
  type FriendView,
} from '../lib/friends'
import { ensureProfile, inviteUrl } from '../lib/profile'
import type { RoomSnapshotView } from '../lib/roomTypes'
import { useSocket } from '../lib/socket'

function StatusDot({ online }: { online: boolean }) {
  return (
    <span
      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink ${
        online ? 'bg-emerald' : 'bg-slate-600'
      }`}
    />
  )
}

function FriendRow({
  friend,
  onInvite,
  onRemove,
}: {
  friend: FriendView
  onInvite: (friend: FriendView) => void
  onRemove: (friend: FriendView) => void
}) {
  const color = friendColor(friend.code)
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="relative">
        <Coin color={color} seat={Math.max(0, COLORS.indexOf(color))} size={30} />
        <StatusDot online={friend.online} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{friend.name}</p>
        <p className={`text-[11px] ${friend.online ? (friend.activity ? 'text-emerald' : 'text-emerald/80') : 'text-slate-500'}`}>
          {presenceLabel(friend)}
        </p>
      </div>
      <span className="font-mono text-[10px] tracking-[0.2em] text-slate-500">{friend.code}</span>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => onInvite(friend)}>
          Invite
        </button>
        <button type="button" className="btn-danger !px-3 !py-1.5 text-xs" onClick={() => onRemove(friend)}>
          Remove
        </button>
      </div>
    </li>
  )
}

function RequestRow({
  request,
  onAccept,
  onDecline,
}: {
  request: FriendRequestView
  onAccept: (request: FriendRequestView) => void
  onDecline: (request: FriendRequestView) => void
}) {
  const color = friendColor(request.code)
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald/25 bg-emerald/[0.06] px-3 py-2.5">
      <Coin color={color} seat={Math.max(0, COLORS.indexOf(color))} size={30} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {request.name} <span className="font-mono text-[10px] tracking-[0.2em] text-slate-400">{request.code}</span>
        </p>
        <p className="text-[11px] text-slate-400">
          Added you · {lastSeenLabel(request.at)} — accept and you appear in each other's lists.
        </p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-primary !px-3 !py-1.5 text-xs" onClick={() => onAccept(request)}>
          Accept
        </button>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => onDecline(request)}>
          Decline
        </button>
      </div>
    </li>
  )
}

export function Friends() {
  const { socket, session } = useSocket()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [profile] = useState(() => ensureProfile(session?.name ?? 'You'))
  const { view, error, request, accept, decline, remove, cancel } = useFriends(socket)
  const [code, setCode] = useState(() => (params.get('add') ?? '').toUpperCase().slice(0, 8))
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const invited = params.get('add')
  const invitedName = params.get('as')

  const friends = view?.friends ?? []
  const incoming = view?.incoming ?? []
  const outgoing = view?.outgoing ?? []
  const online = friends.filter((friend) => friend.online).length

  useEffect(() => {
    if (!socket) return
    const onUpdate = (room: RoomSnapshotView | null) => {
      if (room) navigate(room.started ? `/game/${room.code}` : `/room/${room.code}`)
    }
    socket.on('room:update', onUpdate)
    return () => {
      socket.off('room:update', onUpdate)
    }
  }, [socket, navigate])

  const submit = () => {
    const trimmed = code.trim().toUpperCase()
    if (trimmed.length < 4) {
      setMessage({ tone: 'error', text: 'A friend code is 4–8 letters or numbers.' })
      return
    }
    if (trimmed === (view?.me.code ?? profile.code)) {
      setMessage({ tone: 'error', text: 'That is your own friend code — share it instead.' })
      return
    }
    request(trimmed)
    setCode('')
    setMessage({ tone: 'ok', text: `Request sent to ${trimmed}. They see it the moment they open TWILL.` })
  }

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setMessage({ tone: 'ok', text: `${label} copied — paste it into the chat.` })
    } catch {
      setMessage({ tone: 'error', text: `Could not copy. Here it is: ${value}` })
    }
  }

  const startTable = () => {
    if (!socket) {
      setMessage({ tone: 'error', text: 'Not connected to the server yet.' })
      return
    }
    socket.emit('room:create', { mode: 'private' })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-4xl font-black">Friends</h1>
        <p className="mt-2 text-sm text-slate-400">
          Add someone by friend code. They get the request, and once they accept you both appear in each other's list —
          with who is online and what game they are in.
        </p>
      </div>

      {invited && (
        <div className="rounded-xl border border-emerald/40 bg-emerald/10 px-4 py-2.5 text-sm text-emerald">
          Invite link opened{invitedName ? ` from ${invitedName}` : ''} — code <span className="font-mono">{invited}</span>{' '}
          is filled in below. Send the request to finish.
        </div>
      )}

      <section className="panel space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Your invite link</h2>
            <p className="mt-1 text-xs text-slate-400">
              Friends see you as <span className="font-semibold text-slate-200">{view?.me.name ?? profile.name}</span> —
              anyone who opens this link can send you a request in one tap.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Coin color={profile.color} seat={Math.max(0, COLORS.indexOf(profile.color))} size={22} />
            <span className="font-mono text-sm font-semibold tracking-[0.2em] text-white">
              {view?.me.code ?? profile.code}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-primary"
            onClick={() => void copy(inviteUrl(profile.code, profile.name), 'Invite link')}
          >
            Copy invite link
          </button>
          <button type="button" className="btn-ghost" onClick={() => void copy(profile.code, 'Friend code')}>
            Copy code
          </button>
          <button type="button" className="btn-ghost" onClick={startTable} disabled={!socket}>
            Start a table
          </button>
        </div>
      </section>

      <section className="panel space-y-3 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Requests</h2>
          {incoming.length > 0 && <span className="chip !text-emerald">{incoming.length} waiting</span>}
        </div>

        {incoming.length === 0 ? (
          <p className="text-sm text-slate-400">
            No requests waiting. Share your code or invite link — a request shows up here and in the header.
          </p>
        ) : (
          <ul className="space-y-2">
            {incoming.map((entry) => (
              <RequestRow
                key={entry.code}
                request={entry}
                onAccept={(target) => {
                  accept(target.code)
                  setMessage({ tone: 'ok', text: `You and ${target.name} are friends now.` })
                }}
                onDecline={(target) => {
                  decline(target.code)
                  setMessage({ tone: 'ok', text: `Declined ${target.name}'s request.` })
                }}
              />
            ))}
          </ul>
        )}

        {outgoing.length > 0 && (
          <div className="space-y-2 border-t border-white/5 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Waiting for them</p>
            <ul className="space-y-2">
              {outgoing.map((entry) => (
                <li key={entry.code} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {entry.name}{' '}
                      <span className="font-mono text-[10px] tracking-[0.2em] text-slate-400">{entry.code}</span>
                    </p>
                    <p className="text-[11px] text-slate-400">Request sent {lastSeenLabel(entry.at)} — they accept on their side.</p>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost !px-3 !py-1.5 text-xs"
                    onClick={() => {
                      cancel(entry.code)
                      setMessage({ tone: 'ok', text: 'Request cancelled.' })
                    }}
                  >
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="panel space-y-4 p-6">
        <div>
          <h2 className="font-display text-lg font-bold">Add a friend</h2>
          <p className="mt-1 text-xs text-slate-400">
            Type the code they shared. They will see “wants to be your friend” with your name on it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            id="friendCode"
            aria-label="Friend code"
            className="field max-w-[220px] flex-1 font-mono uppercase tracking-[0.25em]"
            placeholder="ABC123"
            maxLength={8}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit()
            }}
          />
          <button type="button" className="btn-primary" disabled={code.trim().length < 4} onClick={submit}>
            Send request
          </button>
        </div>
        {(message || error) && (
          <p className={`text-xs ${(message?.tone ?? 'error') === 'ok' && !error ? 'text-emerald' : 'text-crimson'}`}>
            {error ?? message?.text}
          </p>
        )}
      </section>

      <section className="panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Your friends</h2>
          <div className="flex items-center gap-2">
            <span className="chip">{friends.length}</span>
            {online > 0 && <span className="chip !text-emerald">{online} online</span>}
          </div>
        </div>

        {!view ? (
          <p className="mt-3 text-sm text-slate-400">Connecting to the TWILL server…</p>
        ) : friends.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No friends yet. Send your invite link, or add someone with the code they shared — nobody is added until they
            accept.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {friends.map((friend) => (
              <FriendRow
                key={friend.code}
                friend={friend}
                onInvite={(target) => void copy(inviteUrl(target.code, target.name), `${target.name}'s code`)}
                onRemove={(target) => {
                  remove(target.code)
                  setMessage({ tone: 'ok', text: `${target.name} removed from your friends.` })
                }}
              />
            ))}
          </ul>
        )}

        <p className="mt-3 text-[10px] text-slate-500">
          Friends and requests are kept on the TWILL server, so both of you see the same list. A friend's status shows
          “Playing …” while they are in a game.
        </p>
      </section>

      <Link to="/games" className="btn-ghost inline-flex">
        Back to Games
      </Link>
    </div>
  )
}
