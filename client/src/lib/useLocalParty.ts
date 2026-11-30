import {
  COLORS,
  PARTY_ICONS,
  applyPartyAction,
  createPartyState,
  mulberry32,
  type PartyAction,
  type PartyDifficulty,
  type PartyKind,
  type PartyPlayerInput,
  type PartyState,
} from '@twill/engine'
import { useCallback, useRef, useState } from 'react'

/** Local mode is always four humans on one device: nobody is a bot. */
export const LOCAL_PLAYER_COUNT = 4

/**
 * Four hot-seat seats. Each rematch passes a higher round, which rotates the
 * starting order, the colours and the animals — the same four people, a fresh
 * looking table.
 */
export function localPlayers(round = 0): PartyPlayerInput[] {
  const shift = round % LOCAL_PLAYER_COUNT
  const order = Array.from({ length: LOCAL_PLAYER_COUNT }, (_, index) => (index + shift) % LOCAL_PLAYER_COUNT)
  return order.map((seatIndex, position) => ({
    id: `local-${seatIndex + 1}`,
    name: `Player ${seatIndex + 1}`,
    color: COLORS[(position + round) % COLORS.length],
    seat: position,
    icon: PARTY_ICONS[(position + round) % PARTY_ICONS.length],
    team: position % 2,
  }))
}

function freshState(kind: PartyKind, difficulty: PartyDifficulty, round = 0): PartyState {
  return createPartyState(
    kind,
    localPlayers(round),
    mulberry32((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0),
    { difficulty, teams: false },
  )
}

/** Offline group game: the same pure engine, four hot-seat players, no server. */
export function useLocalParty(kind: PartyKind, difficulty: PartyDifficulty = 'easy') {
  const [state, setState] = useState<PartyState>(() => freshState(kind, difficulty))
  const [error, setError] = useState<string | null>(null)
  const live = useRef(state)
  const round = useRef(0)
  live.current = state

  const act = useCallback((action: PartyAction) => {
    const previous = live.current
    if (previous.finished) return
    const seat = previous.players[previous.turn]
    if (!seat) return
    try {
      const rng = mulberry32((previous.turnNumber * 2654435761) ^ previous.seq)
      const next = applyPartyAction(previous, seat.id, action, rng)
      live.current = next
      setState(next)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That move is not allowed')
    }
  }, [])

  const restart = useCallback(() => {
    round.current += 1
    const next = freshState(kind, difficulty, round.current)
    live.current = next
    setState(next)
    setError(null)
  }, [kind, difficulty])

  return { state, error, setError, act, restart }
}
