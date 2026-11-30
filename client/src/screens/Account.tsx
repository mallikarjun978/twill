import { COLORS, type Color } from '@twill/engine'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Coin } from '../components/Coin'
import { InstallGuide } from '../components/Install'
import { COLOR_HEX, colorName } from '../lib/colors'
import { announceProfile } from '../lib/friends'
import { resetOnboarding } from '../lib/onboarding'
import { ensureProfile, inviteUrl, updateProfile } from '../lib/profile'
import { useSocket } from '../lib/socket'

export function Account() {
  const { session, setName } = useSocket()
  const [profile, setProfile] = useState(() => ensureProfile(session?.name ?? 'You'))
  const [name, setNameInput] = useState(session?.name ?? profile.name)
  const [status, setStatus] = useState<string | null>(null)

  const seat = Math.max(0, COLORS.indexOf(profile.color))

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setStatus(`${label} copied.`)
    } catch {
      setStatus(`Copy failed — select the text and copy it manually: ${value}`)
    }
  }

  const save = async () => {
    const trimmed = name.trim().slice(0, 20)
    if (!trimmed) {
      setStatus('Enter a display name first.')
      return
    }
    await setName(trimmed)
    setProfile(updateProfile({ name: trimmed, color: profile.color }))
    announceProfile()
    setStatus('Account saved — friends see your new name.')
  }

  const pickColor = (color: Color) => {
    const next = updateProfile({ color })
    setProfile(next)
    announceProfile()
    setStatus(`Avatar set to ${colorName(color)}.`)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-4xl font-black">Account</h1>
        <p className="mt-2 text-sm text-slate-400">
          Your name, avatar coin and friend code. Stored on this device — no password to remember.
        </p>
      </div>

      <section className="panel space-y-5 p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Coin color={profile.color} seat={seat} size={56} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-2xl font-bold" style={{ color: COLOR_HEX[profile.color] }}>
              {profile.name}
            </p>
            <p className="text-xs text-slate-400">
              {colorName(profile.color)} avatar · joined{' '}
              {new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </p>
          </div>
          <span className="chip">{session ? 'connected' : 'offline'}</span>
        </div>

        <div>
          <label htmlFor="accountName" className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Display name
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="accountName"
              className="field"
              maxLength={20}
              value={name}
              placeholder="Your table name"
              onChange={(event) => setNameInput(event.target.value)}
            />
            <button type="button" className="btn-primary shrink-0" onClick={() => void save()}>
              Save
            </button>
          </div>
        </div>

        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">Avatar coin</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {COLORS.map((color, index) => (
              <button
                key={color}
                type="button"
                onClick={() => pickColor(color)}
                aria-pressed={profile.color === color}
                aria-label={`${colorName(color)} avatar`}
                className={`rounded-xl border p-1.5 transition ${
                  profile.color === color ? 'border-white/40 bg-white/10' : 'border-transparent hover:bg-white/5'
                }`}
              >
                <Coin color={color} seat={index} size={30} glow={false} />
              </button>
            ))}
          </div>
        </div>

        {status && <p className="text-xs text-emerald">{status}</p>}
      </section>

      <section className="panel space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Friend code</h2>
            <p className="mt-1 text-sm text-slate-400">
              Share this code, or send your invite link — a friend opens it and adds you in one tap.
            </p>
          </div>
          <Link to="/friends" className="btn-ghost shrink-0">
            Friends
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-3">
          <span className="font-mono text-2xl font-bold tracking-[0.35em] text-white">{profile.code}</span>
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn-ghost !py-1.5 text-xs" onClick={() => void copy(profile.code, 'Code')}>
              Copy code
            </button>
            <button
              type="button"
              className="btn-primary !py-1.5 text-xs"
              onClick={() => void copy(inviteUrl(profile.code, profile.name), 'Invite link')}
            >
              Copy invite link
            </button>
          </div>
        </div>
      </section>

      <section className="panel space-y-4 p-6">
        <div>
          <h2 className="font-display text-lg font-bold">Install TWILL</h2>
          <p className="mt-1 text-sm text-slate-400">
            Install from this link and TWILL gets its own home-screen icon and full-screen table.
          </p>
        </div>
        <InstallGuide />
      </section>

      <section className="panel space-y-3 p-6">
        <h2 className="font-display text-lg font-bold">More</h2>
        <div className="flex flex-wrap gap-2">
          <Link to="/how-to-play" className="btn-ghost">
            Read the rules
          </Link>
          <Link to="/settings" className="btn-ghost">
            Settings
          </Link>
          <Link to="/welcome" className="btn-ghost" onClick={() => resetOnboarding()}>
            Replay the intro
          </Link>
        </div>
      </section>

      <p className="pb-2 text-center text-xs text-slate-500">Developed by: Arjun Reddy</p>
    </div>
  )
}
