import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { dismissInstall, installDismissed, useInstall } from '../lib/install'

/**
 * The one install offer shown on open. It disappears for good once the app is
 * installed (or after "Not now"), and the tour keeps its own install step.
 */
export function InstallPrompt() {
  const { canInstall, installed, ios, install } = useInstall()
  const [dismissed, setDismissed] = useState(() => installDismissed())
  const [busy, setBusy] = useState(false)
  const location = useLocation()

  if (installed || dismissed || location.pathname === '/welcome') return null

  const close = () => {
    dismissInstall()
    setDismissed(true)
  }

  const start = async () => {
    setBusy(true)
    await install()
    setBusy(false)
  }

  return (
    <div className="border-b border-emerald/25 bg-gradient-to-r from-emerald/15 via-ocean/10 to-transparent">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-3 px-3 py-2.5 sm:px-5">
        <img src="/icons/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">Install TWILL</p>
          <p className="text-[11px] leading-snug text-slate-300">
            {ios
              ? 'Tap Share, then “Add to Home Screen” — its own icon, full screen, no browser bars.'
              : canInstall
                ? 'One tap adds it to this device: its own icon, full screen, opens instantly from your home screen.'
                : 'Use your browser menu → Install app for its own icon and full screen.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {canInstall ? (
            <button
              type="button"
              className="btn-primary !px-3 !py-1.5 text-xs"
              disabled={busy}
              onClick={() => void start()}
            >
              {busy ? 'Installing…' : 'Install'}
            </button>
          ) : (
            <Link to="/welcome" className="btn-ghost !px-3 !py-1.5 text-xs">
              How to install
            </Link>
          )}
          <button type="button" className="px-1 text-xs text-slate-400 underline" onClick={close}>
            Not now
          </button>
        </div>
      </div>
    </div>
  )
}

export function InstallButton({ className = 'btn-primary' }: { className?: string }) {
  const { canInstall, installed, install } = useInstall()

  if (installed) {
    return <span className="chip !text-emerald">installed</span>
  }
  if (!canInstall) return null

  return (
    <button type="button" className={className} onClick={() => void install()}>
      Install TWILL
    </button>
  )
}

/** Explains the one manual step browsers that do not fire the install prompt need. */
export function InstallGuide() {
  const { canInstall, installed, ios } = useInstall()

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <InstallButton />
        {installed && <span className="text-xs text-slate-400">Running as the installed app.</span>}
      </div>

      {installed ? (
        <p className="text-sm text-slate-400">
          TWILL is installed on this device. Open it from your home screen or app list — the tile launches the full
          screen table.
        </p>
      ) : canInstall ? (
        <p className="text-sm text-slate-400">
          One tap installs TWILL from this link: its own icon, no browser bars, opens full screen. No app store, no
          download.
        </p>
      ) : ios ? (
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-400">
          <li>Open this link in Safari on your iPhone or iPad.</li>
          <li>
            Tap <span className="font-semibold text-slate-200">Share</span>, then{' '}
            <span className="font-semibold text-slate-200">Add to Home Screen</span>.
          </li>
          <li>Tap Add — TWILL opens full screen from your home screen.</li>
        </ol>
      ) : (
        <p className="text-sm text-slate-400">
          On Chrome or Edge, use the install icon in the address bar, or the browser menu →{' '}
          <span className="font-semibold text-slate-200">Install app</span>. The install button appears here when your
          browser offers it.
        </p>
      )}
    </div>
  )
}
