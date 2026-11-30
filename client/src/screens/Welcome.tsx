import { COLOR_HEX, colorName } from '../lib/colors'
import { Coin } from '../components/Coin'
import { InstallGuide } from '../components/Install'
import { markOnboarded } from '../lib/onboarding'
import { COLORS } from '@twill/engine'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

interface Step {
  eyebrow: string
  title: string
  body: string
  visual: ReactNode
}

function CoinRow() {
  return (
    <div className="flex items-center justify-center gap-3">
      {COLORS.map((color, seat) => (
        <div key={color} className="flex flex-col items-center gap-1">
          <Coin color={color} seat={seat} size={34} />
          <span className="text-[9px] uppercase tracking-wider text-slate-500">{colorName(color)}</span>
        </div>
      ))}
    </div>
  )
}

const STEPS: Step[] = [
  {
    eyebrow: 'Step 1 of 4 · Install',
    title: 'One link, on your home screen',
    body: 'TWILL installs straight from the link you opened — no app store, no download. Installed, it opens full screen like a real game, keeps its own icon and launches instantly.',
    visual: (
      <div className="flex flex-col items-center gap-4">
        <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/40 p-4">
          <img src="/icons/icon-192.png" alt="TWILL icon" className="h-16 w-16 rounded-2xl" />
          <div className="text-left">
            <p className="font-display text-lg font-bold">TWILL</p>
            <p className="text-xs text-slate-400">thread the board</p>
            <p className="mt-1 text-[10px] uppercase tracking-widest text-emerald">Add to home screen</p>
          </div>
        </div>
        <InstallGuide />
      </div>
    ),
  },
  {
    eyebrow: 'Step 2 of 4 · The board',
    title: 'Six seats, one ring',
    body: 'Up to six players share a 36-cell ring, each with their own coin, colour and starting gate. Your three pieces launch on a 5 or a 6, walk the ring, then turn into a private three-cell finish lane that needs the exact roll.',
    visual: <CoinRow />,
  },
  {
    eyebrow: 'Step 3 of 4 · THREADS',
    title: 'Spend threads to bend the board',
    body: 'Roll a six, land on a glowing thread cell or cut a rival to earn THREADS — up to three. Spend one on DASH (+2 steps), SHIELD (protect a piece) or SHIFT (push a rival back three).',
    visual: (
      <div className="grid gap-2">
        {[
          { name: 'THREAD DASH', detail: '+2 steps on this move', tone: 'text-emerald' },
          { name: 'THREAD SHIELD', detail: 'protects a piece until your next turn', tone: 'text-ocean' },
          { name: 'THREAD SHIFT', detail: 'pushes a rival three steps back', tone: 'text-crimson' },
        ].map((ability) => (
          <div
            key={ability.name}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-left"
          >
            <span className={`text-xs font-bold tracking-wider ${ability.tone}`}>{ability.name}</span>
            <span className="text-[11px] text-slate-400">{ability.detail}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    eyebrow: 'Step 4 of 4 · Your table',
    title: 'Invite friends with a link',
    body: 'Your account gets a friend code. Share your invite link and anyone who opens it can add you in one tap. Then create a private table, send the room link, and play from anywhere.',
    visual: (
      <div className="space-y-2 text-left">
        {[
          'Create an account — a name and a friend code, no password.',
          'Add friends with their code or your invite link.',
          'Create a private table and copy the room link into the chat.',
        ].map((line, index) => (
          <div key={line} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald/20 text-[10px] font-bold text-emerald">
              {index + 1}
            </span>
            <span className="text-[12px] text-slate-300">{line}</span>
          </div>
        ))}
      </div>
    ),
  },
]

export function Welcome() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const current = STEPS[step]
  const last = step === STEPS.length - 1

  const finish = (to: string) => {
    markOnboarded()
    navigate(to, { replace: true })
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="font-display text-sm font-black tracking-[0.3em] text-white">TWILL</span>
        </div>
        <button type="button" className="text-xs text-slate-400 underline" onClick={() => finish('/games')}>
          Skip the tour
        </button>
      </div>

      <div className="flex gap-1.5">
        {STEPS.map((item, index) => (
          <span
            key={item.title}
            className={`h-1 flex-1 rounded-full transition ${
              index <= step ? 'bg-gradient-to-r from-emerald to-ocean' : 'bg-white/10'
            }`}
          />
        ))}
      </div>

      <section className="panel space-y-5 p-6 sm:p-8">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">{current.eyebrow}</p>
          <h1 className="mt-2 font-display text-3xl font-black leading-tight sm:text-4xl">{current.title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">{current.body}</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">{current.visual}</div>
      </section>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="btn-ghost"
          disabled={step === 0}
          onClick={() => setStep((value) => Math.max(0, value - 1))}
        >
          Back
        </button>
        <span className="text-[11px] uppercase tracking-widest text-slate-500" style={{ color: COLOR_HEX.emerald }}>
          {step + 1} / {STEPS.length}
        </span>
        {last ? (
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={() => finish('/friends')}>
              Add friends
            </button>
            <button type="button" className="btn-primary" onClick={() => finish('/games')}>
              Play now
            </button>
          </div>
        ) : (
          <button type="button" className="btn-primary" onClick={() => setStep((value) => value + 1)}>
            Next
          </button>
        )}
      </div>
    </div>
  )
}
