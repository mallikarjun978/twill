export const COLORS = ['crimson', 'ocean', 'emerald', 'amber', 'violet', 'rose'] as const
export type Color = (typeof COLORS)[number]

export type Difficulty = 'beginner' | 'normal' | 'advanced' | 'expert'
export type Ability = 'dash' | 'shield' | 'shift'
export type Phase = 'roll' | 'move' | 'finished'

export const PIECES_PER_PLAYER = 3
export const MAX_THREADS = 3
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6

export interface Player {
  id: string
  name: string
  color: Color
  isBot: boolean
  difficulty: Difficulty
  threads: number
  connected: boolean
}

/** Per-player match totals, kept for the end-of-match report. */
export interface PlayerStats {
  rolls: number
  rollTotal: number
  sixes: number
  moves: number
  captures: number
  lost: number
  threadsEarned: number
  threadsSpent: number
  dash: number
  shield: number
  shift: number
}

export interface Piece {
  id: string
  playerId: string
  /** -1 = still in the player's territory. 0..RING_SIZE-1 = ring. LANE = lane. GOAL = finished. */
  progress: number
  shielded: boolean
}

export interface LogEntry {
  id: number
  type: string
  playerId?: string
  message: string
}

export interface GameState {
  players: Player[]
  pieces: Piece[]
  /** match totals keyed by player id */
  stats: Record<string, PlayerStats>
  /** index into players */
  turn: number
  phase: Phase
  dice: number | null
  /** extra steps granted by THREAD DASH for the pending move */
  dashBonus: number
  sixStreak: number
  abilityUsed: boolean
  winner: string | null
  turnNumber: number
  /** monotonically increasing counter for log entries */
  seq: number
  log: LogEntry[]
}

export interface PlayerInput {
  id: string
  name: string
  color: Color
  isBot?: boolean
  difficulty?: Difficulty
}

export interface Move {
  pieceId: string
  from: number
  to: number
  kind: 'launch' | 'advance' | 'finish'
  steps: number
}

export interface AbilityTarget {
  ability: Ability
  pieceId?: string
}

export class GameError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GameError'
  }
}
