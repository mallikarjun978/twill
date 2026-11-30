import { describe, expect, it } from 'vitest'
import {
  COLORS,
  GOAL,
  applyMove,
  chooseMove,
  computeMoves,
  createGame,
  finishedCount,
  legalMoves,
  mulberry32,
  pieceRingCell,
  rollDice,
  useAbility,
  type GameState,
  type PlayerInput,
} from '../src/index'

const TWO: PlayerInput[] = [
  { id: 'a', name: 'Ana', color: 'crimson' },
  { id: 'b', name: 'Bo', color: 'ocean' },
]

/** RNG that always yields the requested dice values, in order. */
function diceSeq(...values: number[]): () => number {
  let i = 0
  return () => {
    const value = values[i % values.length]
    i += 1
    return (value - 1) / 6 + 0.001
  }
}

/** Put the game into a pending-move state with a chosen die and a prepared board. */
function staged(seed: GameState, value: number, prepare?: (s: GameState) => void): GameState {
  const s = structuredClone(seed)
  s.phase = 'move'
  s.dice = value
  prepare?.(s)
  return s
}

function piece(state: GameState, playerId: string, index = 0) {
  return state.pieces.find((p) => p.playerId === playerId && p.id === `${playerId}:${index}`)!
}

describe('createGame', () => {
  it('builds a 2 player game with three pieces each', () => {
    const state = createGame(TWO)
    expect(state.players).toHaveLength(2)
    expect(state.pieces).toHaveLength(6)
    expect(state.phase).toBe('roll')
    expect(state.turn).toBe(0)
    expect(state.dice).toBeNull()
    expect(state.log.length).toBeGreaterThan(0)
  })

  it('rejects duplicate colours and player counts outside 2-6', () => {
    expect(() => createGame([TWO[0], { ...TWO[1], color: 'crimson' }])).toThrow()
    expect(() => createGame([TWO[0]])).toThrow()
    expect(() =>
      createGame(
        Array.from({ length: 7 }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: COLORS[i % COLORS.length] })),
      ),
    ).toThrow()
  })

  it('seats a full six player table with a unique colour each', () => {
    const inputs: PlayerInput[] = COLORS.map((color, i) => ({ id: `p${i}`, name: `P${i}`, color }))
    const state = createGame(inputs)
    expect(state.players).toHaveLength(6)
    expect(state.pieces).toHaveLength(18)
    expect(new Set(state.players.map((p) => p.color)).size).toBe(6)
    expect(Object.keys(state.stats)).toHaveLength(6)
  })
})

describe('rolling', () => {
  it('a six grants a THREAD and offers moves', () => {
    const state = createGame(TWO)
    const next = rollDice(state, diceSeq(6))
    expect(next.dice).toBe(6)
    expect(next.players[0].threads).toBe(1)
    expect(next.phase).toBe('move')
    expect(legalMoves(next)).toHaveLength(3) // all three pieces can launch
  })

  it('a low roll with every piece in territory passes the turn', () => {
    const state = createGame(TWO)
    const next = rollDice(state, diceSeq(3))
    expect(next.turn).toBe(1)
    expect(next.phase).toBe('roll')
    expect(next.dice).toBeNull()
  })

  it('three sixes in a row forfeits the turn', () => {
    let state = createGame(TWO)
    // rolling a six kept offering moves; skip them by forcing a pass through applyMove is not
    // needed — we just roll again via a manufactured 'roll' phase.
    for (let i = 0; i < 2; i += 1) {
      state = rollDice(state, diceSeq(6))
      state = { ...state, phase: 'roll', dice: null }
    }
    state = rollDice(state, diceSeq(6))
    expect(state.turn).toBe(1)
    expect(state.log.some((entry) => entry.type === 'burn')).toBe(true)
  })

  it('is deterministic for a fixed seed', () => {
    const play = () => {
      const rng = mulberry32(42)
      let state = createGame(TWO)
      for (let i = 0; i < 40; i += 1) {
        state = rollDice(state, rng)
        const move = legalMoves(state)[0]
        if (move) state = applyMove(state, move)
      }
      return state
    }
    expect(play()).toEqual(play())
  })
})

describe('movement', () => {
  it('launches onto the start cell with a six', () => {
    const state = staged(createGame(TWO), 6)
    const boot = piece(state, 'a')
    const next = applyMove(state, { pieceId: boot.id, to: 0 })
    expect(boot.progress).toBe(-1) // the original state is never mutated
    expect(piece(next, 'a').progress).toBe(0)
    expect(pieceRingCell(next, piece(next, 'a'))).toBe(0)
    expect(next.turn).toBe(0) // six means roll again
    expect(next.phase).toBe('roll')
  })

  it('refuses to launch with a four', () => {
    const state = staged(createGame(TWO), 4)
    expect(computeMoves(state, 'a')).toHaveLength(0)
  })

  it('requires an exact roll to finish', () => {
    const state = staged(createGame(TWO), 3, (s) => {
      piece(s, 'a').progress = GOAL - 2
    })
    expect(computeMoves(state, 'a').some((m) => m.pieceId === 'a:0')).toBe(false)
  })

  it('finishes a piece on an exact roll', () => {
    const state = staged(createGame(TWO), 2, (s) => {
      piece(s, 'a').progress = GOAL - 2
    })
    const next = applyMove(state, { pieceId: 'a:0', to: GOAL })
    expect(piece(next, 'a').progress).toBe(GOAL)
    expect(finishedCount(next, 'a')).toBe(1)
  })

  it('captures a rival on an unsafe cell and awards a THREAD', () => {
    // 'a' starts at ring 0; ring cell 1 is unsafe. Put Bo's piece on ring 1.
    const state = staged(createGame(TWO), 3, (s) => {
      piece(s, 'a').progress = 0
      piece(s, 'b').progress = 1 // b starts at 6, so progress 1 -> ring 7
      piece(s, 'a').progress = 1 // a at ring 1
    })
    // now b at ring 7 must be attacked from ring 4 with a 3.
    const attack = staged(createGame(TWO), 3, (s) => {
      piece(s, 'a').progress = 4
      piece(s, 'b').progress = 1
    })
    const next = applyMove(attack, { pieceId: 'a:0', to: 7 })
    expect(piece(next, 'a').progress).toBe(7)
    expect(piece(next, 'b').progress).toBe(-1)
    expect(next.players[0].threads).toBe(1)
    expect(state).toBeTruthy()
  })

  it('never captures on a sanctuary cell', () => {
    const state = staged(createGame(TWO), 3, (s) => {
      s.turn = 1 // Bo is on the move
      // ring 3 is a sanctuary and ring 0 is a's start, also a sanctuary.
      // b starts at ring 6, so progress 30 sits it on ring 0 and three steps
      // later it lands on ring 3 where a is waiting.
      piece(s, 'a').progress = 3
      piece(s, 'b').progress = 30
    })
    const next = applyMove(state, { pieceId: 'b:0', to: 33 })
    expect(pieceRingCell(next, piece(next, 'a'))).toBe(3)
    expect(piece(next, 'a').progress).toBe(3)
    expect(piece(next, 'b').progress).toBe(33)
  })

  it('grants a THREAD on a thread cell', () => {
    const state = staged(createGame(TWO), 2, (s) => {
      piece(s, 'a').progress = 0
    })
    const next = applyMove(state, { pieceId: 'a:0', to: 2 })
    expect(next.players[0].threads).toBe(1)
    expect(next.log.some((e) => e.type === 'thread')).toBe(true)
  })

  it('slipstream carries the piece one extra cell', () => {
    const state = staged(createGame(TWO), 4, (s) => {
      piece(s, 'a').progress = 0
    })
    const next = applyMove(state, { pieceId: 'a:0', to: 4 })
    expect(piece(next, 'a').progress).toBe(5)
  })
})

describe('abilities', () => {
  it('THREAD DASH adds two steps to the pending move', () => {
    let state = staged(createGame(TWO), 3, (s) => {
      piece(s, 'a').progress = 0
      s.players[0].threads = 1
    })
    state = useAbility(state, 'dash')
    expect(state.players[0].threads).toBe(0)
    expect(state.dashBonus).toBe(2)
    expect(computeMoves(state, 'a')[0].to).toBe(5)
  })

  it('THREAD SHIELD blocks a capture', () => {
    const state = staged(createGame(TWO), 3, (s) => {
      piece(s, 'a').progress = 4
      piece(s, 'b').progress = 1
      piece(s, 'b').shielded = true
    })
    const next = applyMove(state, { pieceId: 'a:0', to: 7 })
    expect(piece(next, 'b').progress).toBe(1)
    expect(piece(next, 'a').progress).toBe(7)
  })

  it('THREAD SHIFT pulls a rival back three steps', () => {
    let state = createGame(TWO)
    state = structuredClone(state)
    state.players[0].threads = 1
    piece(state, 'b').progress = 10
    const next = useAbility(state, 'shift', 'b:0')
    expect(piece(next, 'b').progress).toBe(7)
    expect(() => useAbility(next, 'shift', 'b:0')).toThrow()
  })

  it('refuses abilities without a THREAD', () => {
    const state = structuredClone(createGame(TWO))
    expect(() => useAbility(state, 'shield', 'a:0')).toThrow()
  })
})

describe('victory', () => {
  it('wins when all three pieces are home', () => {
    const state = staged(createGame(TWO), 2, (s) => {
      piece(s, 'a', 0).progress = GOAL - 2
      piece(s, 'a', 1).progress = GOAL
      piece(s, 'a', 2).progress = GOAL
    })
    const next = applyMove(state, { pieceId: 'a:0', to: GOAL })
    expect(next.winner).toBe('a')
    expect(next.phase).toBe('finished')
  })
})

describe('bots', () => {
  it('always returns a legal move', () => {
    const rng = mulberry32(7)
    let state = createGame([{ ...TWO[0], isBot: true, difficulty: 'expert' }, TWO[1]])
    state = rollDice(state, diceSeq(6))
    const move = chooseMove(state, rng)
    expect(move).not.toBeNull()
    expect(legalMoves(state).some((m) => m.pieceId === move!.pieceId)).toBe(true)
  })

  it('plays a full deterministic match to a winner', () => {
    const rng = mulberry32(1234)
    let state = createGame([
      { id: 'a', name: 'Ana', color: 'crimson', isBot: true, difficulty: 'expert' },
      { id: 'b', name: 'Bo', color: 'ocean', isBot: true, difficulty: 'expert' },
    ])
    let guard = 0
    while (state.phase !== 'finished' && guard < 5000) {
      guard += 1
      if (state.phase === 'roll') {
        state = rollDice(state, rng)
      } else {
        const move = chooseMove(state, rng)
        state = move ? applyMove(state, move) : rollDice({ ...state, phase: 'roll' }, rng)
      }
    }
    expect(state.phase).toBe('finished')
    expect(state.winner).toBeTruthy()
    expect(guard).toBeLessThan(5000)
  })
})
