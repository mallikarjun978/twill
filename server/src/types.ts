import type { Ability, Color, Difficulty, GameState } from '@twill/engine'

export type RoomMode = 'private' | 'solo' | 'quick'

export interface RoomPlayer {
  id: string
  name: string
  color: Color
  isBot: boolean
  difficulty: Difficulty
  ready: boolean
  connected: boolean
}

export interface Room {
  code: string
  mode: RoomMode
  hostId: string
  players: RoomPlayer[]
  state: GameState | null
  seed: number
  createdAt: number
  botTimer: NodeJS.Timeout | null
  /** Match count at this table; every rematch bumps it. */
  round: number
}

export interface RoomSnapshot {
  code: string
  mode: RoomMode
  hostId: string
  players: RoomPlayer[]
  started: boolean
  state: GameState | null
  round: number
}

export interface Session {
  playerId: string
  name: string
}

export interface GameActionPayload {
  ability?: Ability
  pieceId?: string
  to?: number
}
