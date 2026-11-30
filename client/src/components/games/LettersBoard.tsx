import { LETTER_ALPHABET, wordMask, type LettersState } from '@twill/engine'
import { COLOR_HEX } from '../../lib/colors'

export function LettersBoard({
  state,
  canGuess,
  onGuess,
}: {
  state: LettersState
  canGuess: boolean
  onGuess: (letter: string) => void
}) {
  const active = state.players[state.turn]
  const accent = active ? COLOR_HEX[active.color] : '#3aa7ff'
  const mask = wordMask(state)
  const letters = state.word.length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">
            {state.finished ? 'Word found' : 'Secret word'}
          </p>
          <p className="mt-0.5 text-sm font-semibold" style={{ color: accent }}>
            {state.finished
              ? `The word was ${state.word}`
              : canGuess
                ? 'Your turn — pick a letter'
                : `${active?.name ?? 'Player'} is guessing`}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span>
            <span className="font-semibold text-emerald">{state.hits}</span> found
          </span>
          <span>
            <span className="font-semibold text-crimson">{state.misses}</span> misses
          </span>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-center gap-2">
        {mask.split('').map((character, index) => (
          <span
            key={`${character}-${index}`}
            className={`grid h-12 w-9 place-items-center rounded-lg border font-display text-2xl font-black sm:h-14 sm:w-11 ${
              character === '•'
                ? 'border-white/10 bg-black/30 text-slate-600'
                : 'border-ocean/50 bg-ocean/10 text-white'
            }`}
          >
            {character}
          </span>
        ))}
      </div>
      <p className="text-center text-[11px] uppercase tracking-widest text-slate-500">
        {mask.replace(/•/g, '').length} of {letters} letters revealed
      </p>

      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
        {LETTER_ALPHABET.split('').map((letter) => {
          const used = state.guessed.includes(letter)
          const hit = state.revealed.includes(letter)
          return (
            <button
              key={letter}
              type="button"
              disabled={used || !canGuess}
              onClick={() => onGuess(letter)}
              className={`aspect-square rounded-lg border text-sm font-bold transition ${
                hit
                  ? 'border-emerald/40 bg-emerald/20 text-emerald'
                  : used
                    ? 'border-white/5 bg-black/20 text-slate-600 line-through'
                    : canGuess
                      ? 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-ocean/60 hover:bg-ocean/10'
                      : 'border-white/5 bg-black/20 text-slate-500'
              }`}
            >
              {letter}
            </button>
          )
        })}
      </div>
    </div>
  )
}
