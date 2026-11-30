import { InstallGuide } from '../components/Install'
import { resetOnboarding } from '../lib/onboarding'
import { isAudioEnabled, setAudioEnabled } from '../lib/sfx'
import { useSocket } from '../lib/socket'
import { useState } from 'react'
import { Link } from 'react-router-dom'

export function Settings() {
  const { session, setName } = useSocket()
  const [name, setNameInput] = useState(session?.name ?? '')
  const [audio, setAudio] = useState(isAudioEnabled())
  const [status, setStatus] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setStatus('Enter a display name first.')
      return
    }
    await setName(name)
    setStatus('Saved. Your guest identity was refreshed.')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="font-display text-4xl font-black">Settings</h1>
        <p className="mt-2 text-sm text-slate-400">Guest profile and table preferences.</p>
      </div>

      <section className="panel space-y-4 p-6">
        <div>
          <label htmlFor="displayName" className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
            Display name
          </label>
          <input
            id="displayName"
            className="field mt-2"
            maxLength={20}
            value={name}
            onChange={(event) => setNameInput(event.target.value)}
            placeholder="Your table name"
          />
          <p className="mt-1 text-xs text-slate-500">
            Guest id: <span className="font-mono text-slate-400">{session?.playerId ?? 'connecting…'}</span>
          </p>
        </div>

        <button type="button" className="btn-primary" onClick={save}>
          Save profile
        </button>

        <div className="border-t border-white/10 pt-4">
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold">Table sounds</span>
              <span className="block text-xs text-slate-500">Synthesised blips for rolls, threads and wins.</span>
            </span>
            <input
              type="checkbox"
              className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-white/15 transition checked:bg-emerald"
              checked={audio}
              onChange={(event) => {
                setAudio(event.target.checked)
                setAudioEnabled(event.target.checked)
              }}
            />
          </label>
        </div>

        {status && <p className="text-xs text-emerald">{status}</p>}
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-lg font-bold">Account &amp; friends</h2>
        <p className="mt-2 text-sm text-slate-400">
          Your name, avatar coin and friend code live in this browser. Friends are added by code or invite link — no
          password to remember.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/account" className="btn-primary">
            Open account
          </Link>
          <Link to="/friends" className="btn-ghost">
            Friends
          </Link>
          <Link to="/welcome" className="btn-ghost" onClick={() => resetOnboarding()}>
            Replay the intro
          </Link>
          <Link to="/how-to-play" className="btn-ghost">
            Read the rules
          </Link>
        </div>
      </section>

      <section className="panel p-6">
        <h2 className="font-display text-lg font-bold">Install TWILL</h2>
        <p className="mt-2 text-sm text-slate-400">
          Install from the same link you opened — the game gets its own icon and opens full screen.
        </p>
        <div className="mt-4">
          <InstallGuide />
        </div>
      </section>
    </div>
  )
}
