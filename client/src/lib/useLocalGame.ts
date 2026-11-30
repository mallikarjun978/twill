import {
  COLORS,
  applyMove,
  chooseAbility,
  chooseMove,
  createGame,
  currentPlayer,
  mulberry32,
  rollDice,
  useAbility,
  type Ability,
  type Difficulty,
  type GameState,
} from '@twill/engine'
import { useCallback, useEffect, useState } from 'react'

export interface LocalConfig {
  humans: number
  bots: number
  difficulty: Difficulty
}

const BOT_NAMES = ['Nyx', 'Vex', 'Orin', 'Sable', 'Kite', 'Mira']

function buildGame(config: LocalConfig): GameState {
  const inputs = []
  for (let i = 0; i < config.humans; i += 1) {
    inputs.push({
      id: `p${i + 1}`,
      name: config.humans === 1 ? 'You' : `Player ${i + 1}`,
      color: COLORS[i],
    })
  }
  for (let i = 0; i < config.bots; i += 1) {
    inputs.push({
      id: `b${i + 1}`,
      name: BOT_NAMES[i % BOT_NAMES.length],
      color: COLORS[config.humans + i],
      isBot: true,
      difficulty: config.difficulty,
    })
  }
  return createGame(inputs)
}

/** Local / hot-seat match running entirely in the browser on the shared rules engine. */
export function useLocalGame(config: LocalConfig) {
  const [state, setState] = useState<GameState>(() => buildGame(config))
  const [error, setError] = useState<string | null>(null)

  const run = useCallback((fn: (s: GameState) => GameState) => {
    setState((prev) => {
      try {
        const next = fn(prev)
        setError(null)
        return next
      } catch (err) {
        setError(err instanceof Error ? err.message : 'That move is not allowed')
        return prev
      }
    })
  }, [])

  useEffect(() => {
    if (state.phase === 'finished') return
    if (!currentPlayer(state).isBot) return

    const timer = setTimeout(() => {
      setState((prev) => {
        if (prev.phase === 'finished') return prev
        if (!currentPlayer(prev).isBot) return prev
        const rng = mulberry32((prev.turnNumber * 7919 + prev.seq * 104729) >>> 0)
        try {
          let next = prev
          const opening = chooseAbility(next, rng)
          if (opening) next = useAbility(next, opening.ability, opening.pieceId)
          if (next.phase === 'roll') next = rollDice(next, rng)
          if (next.phase === 'move') {
            const boost = chooseAbility(next, rng)
            if (boost) next = useAbility(next, boost.ability, boost.pieceId)
            const move = chooseMove(next, rng)
            if (move) next = applyMove(next, move)
          }
          return next
        } catch {
          // Never leave a hot-seat table wedged on a bot: hand the turn on.
          return {
            ...prev,
            phase: 'roll',
            dice: null,
            dashBonus: 0,
            abilityUsed: false,
            turn: (prev.turn + 1) % prev.players.length,
            turnNumber: prev.turnNumber + 1,
          }
        }
      })
    }, 800)

    return () => clearTimeout(timer)
  }, [state])

  const roll = useCallback(() => {
    run((s) => rollDice(s, Math.random))
  }, [run])

  const move = useCallback(
    (pieceId: string, to: number) => {
      run((s) => applyMove(s, { pieceId, to }))
    },
    [run],
  )

  const ability = useCallback(
    (kind: Ability, pieceId?: string) => {
      run((s) => useAbility(s, kind, pieceId))
    },
    [run],
  )

  const restart = useCallback(() => {
    setState(buildGame(config))
    setError(null)
  }, [config])

  return { state, error, setError, roll, move, ability, restart }
}
