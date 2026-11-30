import { Link } from 'react-router-dom'

const beats = [
  {
    title: 'The ring',
    body: 'Twenty-four cells form one closed thread. Each colour starts at its own cell and walks the ring before peeling off into a private three-cell lane.',
  },
  {
    title: 'Launching',
    body: 'Pieces begin in your territory. A roll of 5 or 6 launches one piece onto your start cell. A 6 also grants a THREAD and an extra roll — three sixes in a row burns your turn.',
  },
  {
    title: 'Moving and cutting',
    body: 'Each roll moves one piece that many cells forward. Land on a rival on any non-sanctuary cell and it returns to its territory, earning you a THREAD.',
  },
  {
    title: 'Landing cells',
    body: 'Sanctuary cells (marked with a ring) block captures. Thread cells (green diamond) grant a THREAD. Slipstream cells (blue chevron) carry the piece one extra cell.',
  },
  {
    title: 'Finishing',
    body: 'Your lane needs the exact roll — overshooting is illegal, so choose another piece or pass. Bring all three pieces home to win.',
  },
]

const abilities = [
  { name: 'THREAD DASH', cost: '1 THREAD', body: 'Add +2 steps to the move you are about to make.' },
  { name: 'THREAD SHIELD', cost: '1 THREAD', body: 'Protect one of your pieces until your next turn begins.' },
  { name: 'THREAD SHIFT', cost: '1 THREAD', body: 'Push a rival piece on the outer ring three steps back.' },
]

export function HowToPlay() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-4xl font-black">How to play TWILL</h1>
        <p className="mt-2 text-sm text-slate-400">
          Two to six players, three pieces each, one shared ring, one coin per seat. First to thread all three pieces home wins.
        </p>
      </div>

      <section className="space-y-3">
        {beats.map((beat, index) => (
          <article key={beat.title} className="panel flex gap-4 p-5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 font-display text-sm font-bold">
              {index + 1}
            </span>
            <div>
              <h2 className="font-display text-lg font-bold">{beat.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{beat.body}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">THREADS</h2>
        <p className="mt-1 text-sm text-slate-300">
          You hold at most three THREADS. A roll of six, a capture, or landing on a thread cell earns one. Spend at
          most one ability per turn:
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          {abilities.map((ability) => (
            <li key={ability.name} className="rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="text-xs font-bold tracking-wide text-emerald">{ability.name}</p>
              <p className="mt-0.5 text-[11px] uppercase tracking-widest text-slate-500">{ability.cost}</p>
              <p className="mt-2 text-xs text-slate-300">{ability.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-lg font-bold">Fair play</h2>
        <p className="mt-1 text-sm text-slate-300">
          TWILL is server-authoritative: the server rolls the die, validates every move against the rules engine, and
          rejects anything out of turn. Your browser never decides the outcome.
        </p>
        <div className="mt-4 flex gap-2">
          <Link to="/games" className="btn-primary">
            Find a table
          </Link>
          <Link to="/" className="btn-ghost">
            Home
          </Link>
        </div>
      </section>
    </div>
  )
}
