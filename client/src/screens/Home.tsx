import { PARTY_INFO, PARTY_KINDS } from '@twill/engine'
import { InstallButton } from '../components/Install'
import { GameIcon } from '../components/games/GameIcons'
import { Link } from 'react-router-dom'

const features = [
  {
    title: 'One thread, four colours',
    body: 'Every player walks the same 24-cell ring before turning into a private three-cell finish lane.',
    accent: 'from-ocean/25 to-transparent',
  },
  {
    title: 'THREAD is the currency',
    body: 'Roll sixes, land on thread cells and cut rivals to store up to three THREADS for dash, shield and shift.',
    accent: 'from-emerald/25 to-transparent',
  },
  {
    title: 'Played on the server',
    body: 'Every roll, move and ability is validated by an authoritative rules engine — invite friends with a room code.',
    accent: 'from-crimson/25 to-transparent',
  },
]

export function Home() {
  return (
    <div className="space-y-12">
      <section className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <span className="chip">2–6 players · 3 pieces each · one coin per seat</span>
          <h1 className="mt-5 font-display text-6xl font-black leading-[0.95] tracking-tight sm:text-7xl">
            <span className="title-gradient">TWILL</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-300">
            A 3D board game about tension and threading. Roll the die, stretch your pieces around the ring, and
            spend THREADS to bend the board in your favour.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/games" className="btn-primary px-6 py-3 text-base">
              Play now
            </Link>
            <InstallButton className="btn-ghost px-6 py-3 text-base" />
            <Link to="/how-to-play" className="btn-ghost px-6 py-3 text-base">
              How to play
            </Link>
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Install TWILL straight from this link — no app store. Your account and friends live in{' '}
            <Link to="/account" className="underline">
              your profile
            </Link>
            .
          </p>
        </div>

        <div className="panel relative overflow-hidden p-6">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-ocean/20 blur-3xl" />
          <div className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-crimson/20 blur-3xl" />
          <div className="relative grid gap-3">
            {[
              { label: 'Crimson', color: '#ff3d68', value: 'Crimson threads' },
              { label: 'Ocean', color: '#3aa7ff', value: 'Ocean threads' },
              { label: 'Emerald', color: '#2fe6a1', value: 'Emerald threads' },
              { label: 'Amber', color: '#ffb938', value: 'Amber threads' },
            ].map((row) => (
              <div key={row.label} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2.5">
                <span className="h-3 w-3 rounded-full" style={{ background: row.color, boxShadow: `0 0 14px ${row.color}` }} />
                <span className="text-sm text-slate-300">{row.value}</span>
                <span className="ml-auto text-[10px] uppercase tracking-widest text-slate-500">3 pieces</span>
              </div>
            ))}
          </div>
          <div className="relative mt-6 rounded-xl border border-white/10 bg-gradient-to-br from-white/10 to-transparent p-4 text-center">
            <p className="text-[11px] uppercase tracking-widest text-slate-400">Win condition</p>
            <p className="mt-1 text-sm text-slate-200">
              Bring all three pieces home. Finish lane needs the exact roll.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {features.map((feature) => (
          <article key={feature.title} className={`panel bg-gradient-to-br ${feature.accent} p-5`}>
            <h2 className="font-display text-lg font-bold text-white">{feature.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{feature.body}</p>
          </article>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl font-bold">More games for the group</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Same six seats, same invite link — three quick games to play between TWILL matches.
            </p>
          </div>
          <Link to="/games" className="btn-ghost">
            Open the games hub
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {PARTY_KINDS.map((kind) => (
            <Link
              key={kind}
              to="/games"
              className="panel flex items-center gap-3 p-4 transition hover:border-white/25"
            >
              <GameIcon kind={kind} size={40} />
              <div className="min-w-0">
                <p className="font-display text-base font-bold text-white">{PARTY_INFO[kind].name}</p>
                <p className="text-[11px] uppercase tracking-widest text-slate-500">{PARTY_INFO[kind].players}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="panel flex flex-col items-center gap-4 p-8 text-center">
        <h2 className="font-display text-3xl font-bold">Four ways to thread</h2>
        <p className="max-w-2xl text-sm text-slate-400">
          Every game opens with two choices: an AI table that fills with bots and starts at once, or a private room
          with a six-character code you share with friends — where the host picks individual play or a team game. Local
          mode puts four people on one device, offline.
        </p>
        <Link to="/games" className="btn-primary px-6 py-3">
          Choose a game
        </Link>
      </section>
    </div>
  )
}
