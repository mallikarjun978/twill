import { useSocket } from '../lib/socket'
import { COLORS } from '@twill/engine'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { Coin } from './Coin'
import { InstallButton, InstallPrompt } from './Install'
import { ensureProfile, updateProfile } from '../lib/profile'
import { announceProfile, useFriendInvites, useFriends } from '../lib/friends'

const navLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 sm:text-sm ${
    isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'
  }`

export function Shell({ children }: { children: ReactNode }) {
  const { session, error, socket } = useSocket()
  const location = useLocation()
  const [profile, setProfile] = useState(() => ensureProfile())
  const { view } = useFriends(socket)
  const { invite, clear: clearInvite } = useFriendInvites(socket)
  const navigate = useNavigate()
  const pending = view?.incoming.length ?? 0

  const joinInvite = () => {
    if (!invite) return
    clearInvite()
    navigate(invite.kind === 'party' ? `/party/${invite.roomCode}` : `/room/${invite.roomCode}`)
  }

  useEffect(() => {
    if (!session?.name) return
    setProfile((previous) => {
      if (previous.name === session.name) return previous
      const next = updateProfile({ name: session.name })
      announceProfile()
      return next
    })
  }, [session?.name])

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-white/5 bg-black/20 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-emerald to-ocean text-sm font-black text-ink">
              T
            </span>
            <span className="hidden font-display text-lg font-bold tracking-[0.28em] text-white sm:inline">TWILL</span>
          </Link>

          <nav className="flex items-center gap-0.5 sm:gap-1">
            <NavLink to="/games" className={navLink}>
              Games
            </NavLink>
            <NavLink to="/local" className={navLink}>
              Local
            </NavLink>
            <NavLink to="/friends" className={navLink}>
              <span className="inline-flex items-center gap-1">
                Friends
                {pending > 0 && (
                  <span className="grid h-4 min-w-4 place-items-center rounded-full bg-emerald px-1 text-[10px] font-bold leading-none text-ink">
                    {pending}
                  </span>
                )}
              </span>
            </NavLink>
            <NavLink to="/how-to-play" className={(state) => `${navLink(state)} hidden sm:inline-flex`}>
              Rules
            </NavLink>
            <NavLink to="/settings" className={(state) => `${navLink(state)} hidden sm:inline-flex`}>
              Settings
            </NavLink>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <InstallButton className="btn-ghost hidden !px-2.5 !py-1.5 text-xs lg:inline-flex" />
            <Link
              to="/account"
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-2 py-1 transition hover:border-white/30 sm:px-2.5 sm:py-1.5"
              title="Your account"
            >
              <Coin color={profile.color} seat={Math.max(0, COLORS.indexOf(profile.color))} size={18} glow={false} />
              <span className="max-w-[72px] truncate text-xs font-semibold text-slate-200 sm:max-w-none">
                {session ? profile.name : 'connecting…'}
              </span>
            </Link>
          </div>
        </div>
        {error && (
          <div className="border-t border-crimson/30 bg-crimson/10 px-5 py-2 text-center text-xs text-crimson">
            {error}
          </div>
        )}
      </header>

      <InstallPrompt />

      {pending > 0 && location.pathname !== '/friends' && (
        <div className="border-b border-emerald/25 bg-emerald/10">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-xs sm:px-5">
            <span className="font-semibold text-white">{view?.incoming[0]?.name ?? 'Someone'}</span>
            <span className="text-slate-300">
              {pending > 1 ? `and ${pending - 1} more want` : 'wants'} to be your friend
            </span>
            <Link to="/friends" className="btn-primary ml-auto !px-2.5 !py-1 text-[11px]">
              {pending > 1 ? 'Review requests' : 'Accept or decline'}
            </Link>
          </div>
        </div>
      )}

      {invite && (
        <div className="border-b border-amber/30 bg-amber/10">
          <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-xs sm:px-5">
            <span className="font-semibold text-white">{invite.fromName}</span>
            <span className="text-slate-300">invited you to {invite.game}</span>
            <span className="rounded border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.2em] text-slate-300">
              {invite.roomCode}
            </span>
            <div className="ml-auto flex gap-2">
              <button type="button" className="btn-primary !px-2.5 !py-1 text-[11px]" onClick={joinInvite}>
                Join table
              </button>
              <button type="button" className="btn-ghost !px-2.5 !py-1 text-[11px]" onClick={clearInvite}>
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-5 sm:py-8">{children}</main>

      <footer className="border-t border-white/5 px-5 py-4 text-center text-xs text-slate-500">
        TWILL · an original thread-and-dice board game · server-authoritative multiplayer ·{' '}
        <Link to="/account" className="underline">
          Account
        </Link>{' '}
        ·{' '}
        <Link to="/friends" className="underline">
          Friends
        </Link>
      </footer>
    </div>
  )
}
