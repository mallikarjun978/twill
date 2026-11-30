const PIPS: Record<number, Array<[number, number]>> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 2],
  ],
}

export function DiceFace({
  value,
  accent,
  size = 80,
}: {
  value: number | null
  accent: string
  size?: number
}) {
  return (
    <div
      className="grid grid-cols-3 grid-rows-3 rounded-2xl border border-white/20 bg-slate-100 shadow-lg"
      style={{ width: size, height: size, padding: size * 0.12, gap: size * 0.045 }}
      aria-label={value ? `Die showing ${value}` : 'Die not rolled'}
    >
      {Array.from({ length: 9 }, (_, index) => {
        const row = Math.floor(index / 3)
        const col = index % 3
        const filled = value !== null && (PIPS[value] ?? []).some(([r, c]) => r === row && c === col)
        return (
          <span
            key={index}
            className="rounded-full transition"
            style={{ background: filled ? accent : 'transparent' }}
          />
        )
      })}
    </div>
  )
}

export function ThreadPips({ count }: { count: number }) {
  return (
    <div className="flex items-center gap-1" title={`${count} THREAD${count === 1 ? '' : 'S'}`}>
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className={`h-2 w-6 rounded-full transition ${
            index < count ? 'bg-emerald shadow-[0_0_8px_rgba(47,230,161,0.8)]' : 'bg-white/10'
          }`}
        />
      ))}
    </div>
  )
}
