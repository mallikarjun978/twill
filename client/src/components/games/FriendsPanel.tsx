import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Coin } from '../Coin'
import { friendColor, presenceLabel, useFriends, type FriendView } from '../../lib/friends'
import { ensureProfile } from '../../lib/profile'
import { useSocket } from '../../lib/socket'

function StatusDot({ online }: { online: boolean }) {
  return (
    <span
      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink ${
        online ? 'bg-emerald' : 'bg-slate-600'
      }`}
    />
  )
}

/**
 * The friend list inside a freshly created room: an online friend gets a Join
 * invite straight to this table, an offline friend's link is copied instead,
 * and anyone new can be added by friend code without leaving the room.
 */
export function FriendsPanel({ roomCode, kind }: { roomCode: string; kind: 'party' | 'twill' }) {
  const { socket } = useSocket()
  const { view, error, request, invite } = useFriends(socket)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState<string[]>([])
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)

  const friends = view?.friends ?? []
  const online = friends.filter((friend) => friend.online).length
  const myCode = view?.me.code ?? ensureProfile().code
  const link = `${window.location.origin}/${kind === 'party' ? 'party' : 'room'}/${roomCode}`

  const ask = (friend: FriendView) => {
    if (!friend.online) {
      void copyLink(friend)
      return
    }
    invite(friend.code, roomCode, kind)
    setSent((list) => [...list, friend.code])
    setMessage({ tone: 'ok', text: `Invited ${friend.name} — they get a Join button on their screen.` })
  }

  const copyLink = async (friend: FriendView) => {
    try {
      await navigator.clipboard.writeText(link)
      setMessage({ tone: 'ok', text: `${friend.name} is offline — their invite link is copied, send it to them.` })
    } catch {
      setMessage({ tone: 'error', text: `Could not copy. Send them the room code ${roomCode}.` })
    }
  }

  const submit = () => {
    const trimmed = code.trim().toUpperCase()
    if (trimmed.length < 4) {
      setMessage({ tone: 'error', text: 'A friend code is 4–8 letters or numbers.' })
      return
    }
    if (trimmed === myCode) {
      setMessage({ tone: 'error', text: 'That is your own friend code — share it instead.' })
      return
    }
    request(trimmed)
    setCode('')
    setMessage({ tone: 'ok', text: `Request sent to ${trimmed}. They see it next time they open TWILL.` })
  }

  return (
    <section className="panel space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Friends</h2>
        <div className="flex items-center gap-1.5">
          <span className="chip">{friends.length}</span>
          {online > 0 && <span className="chip !text-emerald">{online} online</span>}
        </div>
      </div>
      <p className="text-xs text-slate-400">
        Add a player straight from your friends list — an online friend gets a Join invite for this table.
      </p>

      {!view ? (
        <p className="text-sm text-slate-400">Connecting to the TWILL server…</p>
      ) : friends.length === 0 ? (
        <p className="text-sm text-slate-400">
          No friends yet. Add someone with the code they shared, or open your{' '}
          <Link to="/friends" className="underline">
            friends page
          </Link>{' '}
          to share your invite link.
        </p>
      ) : (
        <ul className="divide-y divide-white/5">
          {friends.map((friend) => {
            const invited = sent.includes(friend.code)
            return (
              <li key={friend.code} className="flex flex-wrap items-center gap-2.5 py-2.5">
                <div className="relative">
                  <Coin color={friendColor(friend.code)} seat={0} size={26} glow={false} />
                  <StatusDot online={friend.online} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{friend.name}</p>
                  <p
                    className={`truncate text-[11px] ${
                      friend.online ? (friend.activity ? 'text-emerald' : 'text-emerald/80') : 'text-slate-500'
                    }`}
                  >
                    {presenceLabel(friend)}
                  </p>
                </div>
                <button
                  type="button"
                  className={`${invited ? 'btn-ghost' : 'btn-primary'} !px-2.5 !py-1 text-[11px]`}
                  onClick={() => ask(friend)}
                >
                  {invited ? 'Invited ✓' : friend.online ? 'Add' : 'Copy link'}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="space-y-2 border-t border-white/5 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">Add a friend</p>
        <div className="flex gap-2">
          <input
            aria-label="Friend code"
            className="field min-w-0 flex-1 font-mono uppercase tracking-[0.25em]"
            placeholder="ABC123"
            maxLength={8}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit()
            }}
          />
          <button type="button" className="btn-primary !px-3 !py-1.5 text-xs" disabled={code.trim().length < 4} onClick={submit}>
            Send request
          </button>
        </div>
        {(message || error) && (
          <p className={`text-[11px] ${(message?.tone ?? 'error') === 'ok' && !error ? 'text-emerald' : 'text-crimson'}`}>
            {error ?? message?.text}
          </p>
        )}
        <Link to="/friends" className="inline-block text-[11px] text-slate-400 underline">
          All friends and requests
        </Link>
      </div>
    </section>
  )
}
