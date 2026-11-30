/**
 * TWILL board geometry.
 *
 * The board is a single closed "thread" (ring) of RING_SIZE cells.
 * Each player enters at their own start cell and walks nearly the whole ring
 * before turning into a short private finishing lane.
 *
 * progress: -1 territory | 0..RING_SIZE-1 ring | RING_SIZE..GOAL-1 lane | GOAL finished
 */
/**
 * Six seats, six cells each: start, thread, sanctuary, slipstream, plain, plain.
 * The ring grew from 24 to 36 cells so that six launch cells stay evenly spaced.
 */
export const RING_SIZE = 36
export const LANE_LENGTH = 3
export const GOAL = RING_SIZE + LANE_LENGTH // 39
export const START_OFFSETS = [0, 6, 12, 18, 24, 30] as const

/** Sanctuary cells: no capture can happen here. Every start cell plus the cell three on. */
export const SAFE_CELLS: ReadonlySet<number> = new Set(Array.from({ length: RING_SIZE / 3 }, (_, i) => i * 3))

/** Thread cells award +1 THREAD when a piece lands on them (two cells after each start). */
export const THREAD_CELLS: ReadonlySet<number> = new Set(START_OFFSETS.map((start) => start + 2))

/** Slipstream cells carry the landing piece one extra cell forward (four after each start). */
export const SLIPSTREAM_CELLS: ReadonlySet<number> = new Set(START_OFFSETS.map((start) => start + 4))

export type CellKind = 'territory' | 'ring' | 'lane' | 'goal'

export function ringIndexFor(playerIndex: number, progress: number): number {
  return (START_OFFSETS[playerIndex] + progress) % RING_SIZE
}

export function isSafeCell(cell: number): boolean {
  return SAFE_CELLS.has(((cell % RING_SIZE) + RING_SIZE) % RING_SIZE)
}

export function isThreadCell(cell: number): boolean {
  return THREAD_CELLS.has(((cell % RING_SIZE) + RING_SIZE) % RING_SIZE)
}

export function isSlipstreamCell(cell: number): boolean {
  return SLIPSTREAM_CELLS.has(((cell % RING_SIZE) + RING_SIZE) % RING_SIZE)
}

export function cellKind(progress: number): CellKind {
  if (progress < 0) return 'territory'
  if (progress < RING_SIZE) return 'ring'
  if (progress < GOAL) return 'lane'
  return 'goal'
}

/** Steps remaining before the piece can finish. */
export function stepsToGoal(progress: number): number {
  return GOAL - progress
}
