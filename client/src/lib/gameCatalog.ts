import { PARTY_INFO, PARTY_KINDS, type PartyKind } from '@twill/engine'

/** Every playable game on the site: TWILL plus the three group games. */
export type CatalogGameId = 'twill' | PartyKind

export interface CatalogGame {
  id: CatalogGameId
  name: string
  players: string
  tagline: string
  accent: string
}

export const GAME_CATALOG: CatalogGame[] = [
  {
    id: 'twill',
    name: 'TWILL',
    players: '2–6 players',
    tagline: 'The original 3D board — roll, thread the ring and bring three pieces home.',
    accent: '#ff3d68',
  },
  ...PARTY_KINDS.map(
    (kind): CatalogGame => ({
      id: kind,
      name: PARTY_INFO[kind].name,
      players: PARTY_INFO[kind].players,
      tagline: PARTY_INFO[kind].tagline,
      accent: PARTY_INFO[kind].accent,
    }),
  ),
]
