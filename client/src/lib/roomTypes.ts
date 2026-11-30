export interface RoomPlayerView {
  id: string
  name: string
  color: 'crimson' | 'ocean' | 'emerald' | 'amber'
  isBot: boolean
  difficulty: string
  ready: boolean
  connected: boolean
}

export interface RoomSnapshotView {
  code: string
  mode: 'private' | 'solo' | 'quick'
  hostId: string
  players: RoomPlayerView[]
  started: boolean
  state: import('@twill/engine').GameState | null
  round: number
}
