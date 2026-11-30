import { describe, expect, it } from 'vitest'
import {
  COLORS,
  EASY_SNAKES,
  GameError,
  applyPartyAction,
  createLetters,
  createMemory,
  createPartyState,
  createSnakes,
  guessLetter,
  mulberry32,
  partyScores,
  rollSnakes,
  snakesFor,
  teamScores,
  type MemoryState,
  type PartyPlayerInput,
} from '../src/index'

function players(count: number): PartyPlayerInput[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index}`,
    name: `P${index}`,
    color: COLORS[index % COLORS.length],
    seat: index,
  }))
}

/** RNG that yields the requested dice values in order. */
function diceSeq(...values: number[]): () => number {
  let i = 0
  return () => {
    const value = values[i % values.length]
    i += 1
    return (value - 1) / 6 + 0.001
  }
}

describe('easy and hard boards', () => {
  const options = (difficulty: 'easy' | 'hard', teams = false) => ({ difficulty, teams })

  it('easy snakes has fewer snakes than the hard board', () => {
    expect(Object.keys(EASY_SNAKES).length).toBeLessThan(Object.keys(snakesFor('hard')).length)
    expect(snakesFor('easy')[17]).toBeUndefined()
    expect(snakesFor('hard')[17]).toBe(4)
  })

  it('easy lets a token finish with an overshoot, hard needs the exact roll', () => {
    const easy = createSnakes(players(2), options('easy'))
    easy.seats[0].pos = 98
    const easyDone = rollSnakes({ ...easy, turn: 0 }, diceSeq(5))
    expect(easyDone.seats[0].pos).toBe(100)
    expect(easyDone.finished).toBe(true)

    const hard = createSnakes(players(2), options('hard'))
    hard.seats[0].pos = 98
    const hardMiss = rollSnakes({ ...hard, turn: 0 }, diceSeq(5))
    expect(hardMiss.seats[0].pos).toBe(98)
    expect(hardMiss.finished).toBe(false)
  })

  it('easy words are short and start with a letter revealed', () => {
    const state = createLetters(players(2), mulberry32(21), options('easy'))
    expect(state.revealed).toEqual([state.word[0]])
    expect(state.word.length).toBeLessThanOrEqual(7)
  })

  it('hard words are longer', () => {
    const state = createLetters(players(2), mulberry32(22), options('hard'))
    expect(state.word.length).toBeGreaterThanOrEqual(6)
  })

  it('easy memory deals 8 pairs and hard deals 15', () => {
    const easy = createMemory(players(2), mulberry32(23), options('easy'))
    const hard = createMemory(players(2), mulberry32(24), options('hard'))
    expect(easy.cards).toHaveLength(16)
    expect(hard.cards).toHaveLength(30)
    expect(hard.pairs).toBe(15)
  })
})

describe('teams', () => {
  it('refuses team mode on an odd table', () => {
    expect(() => createPartyState('snakes', players(3), mulberry32(1), { difficulty: 'easy', teams: true })).toThrow(
      'even number',
    )
  })

  it('accepts an even table of two', () => {
    const state = createPartyState('snakes', players(2), mulberry32(1), { difficulty: 'easy', teams: true })
    expect(state.teams).toBe(true)
  })

  it('splits four seats into two teams and sums their scores', () => {
    const seats = players(4).map((player) => ({ ...player, team: player.seat % 2 }))
    const state = createSnakes(seats, { difficulty: 'easy', teams: true })
    state.seats[0].pos = 10
    state.seats[2].pos = 6
    state.seats[1].pos = 4
    state.seats[3].pos = 2
    const totals = teamScores(state)
    expect(totals).toHaveLength(2)
    expect(totals[0].score).toBe(16)
    expect(totals[1].score).toBe(6)
  })

  it('a team wins together when one member reaches 100', () => {
    const seats = players(4).map((player) => ({ ...player, team: player.seat % 2 }))
    const state = createSnakes(seats, { difficulty: 'easy', teams: true })
    state.seats[0].pos = 99
    const next = rollSnakes({ ...state, turn: 0 }, diceSeq(1))
    expect(next.finished).toBe(true)
    expect(next.winners).toEqual(['p0', 'p2'])
  })
})

describe('icons', () => {
  it('gives every seat its own icon by default', () => {
    const state = createSnakes(players(6))
    const icons = partyScores(state).map((entry) => entry.icon)
    expect(new Set(icons).size).toBe(6)
  })

  it('shows the icon the player picked', () => {
    const seats = players(2)
    seats[1] = { ...seats[1], icon: 'octopus' }
    const state = createSnakes(seats)
    expect(partyScores(state).find((entry) => entry.id === 'p1')?.icon).toBe('octopus')
  })
})

describe('party rooms', () => {
  it('builds all three games for 2 to 6 players', () => {
    for (const kind of ['snakes', 'letters', 'memory'] as const) {
      const two = createPartyState(kind, players(2), mulberry32(1))
      expect(two.kind).toBe(kind)
      expect(two.players).toHaveLength(2)
      const six = createPartyState(kind, players(6), mulberry32(2))
      expect(six.players).toHaveLength(6)
      expect(six.finished).toBe(false)
      expect(six.winners).toHaveLength(0)
    }
  })

  it('refuses fewer than two or more than six players', () => {
    expect(() => createPartyState('snakes', players(1), mulberry32(1))).toThrow(GameError)
    expect(() =>
      createPartyState(
        'memory',
        Array.from({ length: 7 }, (_, index) => ({
          id: `p${index}`,
          name: `P${index}`,
          color: COLORS[index % COLORS.length],
          seat: index,
        })),
        mulberry32(1),
      ),
    ).toThrow(GameError)
  })

  it('only lets the active seat act', () => {
    const state = createSnakes(players(3))
    expect(() => applyPartyAction(state, 'p1', { type: 'snakes:roll' }, mulberry32(1))).toThrow('Wait for your turn')
    expect(() => applyPartyAction(state, 'p0', { type: 'memory:flip', index: 0 }, mulberry32(1))).toThrow()
  })
})

describe('snakes and ladders', () => {
  it('moves the current seat by the die and passes the turn', () => {
    let state = createSnakes(players(2))
    state = rollSnakes(state, diceSeq(2))
    expect(state.dice).toBe(2)
    expect(state.seats[0].pos).toBe(2)
    expect(state.turn).toBe(1)
    expect(state.turnNumber).toBe(1)
  })

  it('climbs a ladder on cell 3', () => {
    const state = rollSnakes(createSnakes(players(2)), diceSeq(3))
    expect(state.seats[0].pos).toBe(22)
    expect(state.lastMove?.ladder).toBe(true)
  })

  it('slides down a snake on cell 32', () => {
    const state = { ...createSnakes(players(2)), turn: 0 }
    state.seats[0].pos = 29
    const next = rollSnakes(state, diceSeq(3))
    expect(next.seats[0].pos).toBe(10)
    expect(next.lastMove?.snake).toBe(true)
  })

  it('needs an exact roll to finish and wins on 100', () => {
    let state = createSnakes(players(2), { difficulty: 'hard', teams: false })
    state = { ...state, seats: state.seats.map((seat, index) => (index === 0 ? { ...seat, pos: 99 } : seat)) }
    state = rollSnakes(state, diceSeq(3))
    expect(state.seats[0].pos).toBe(99)
    expect(state.finished).toBe(false)

    state = { ...state, turn: 0 }
    state = rollSnakes(state, diceSeq(1))
    expect(state.seats[0].pos).toBe(100)
    expect(state.finished).toBe(true)
    expect(state.winners).toEqual(['p0'])
  })

  it('never moves a completed game', () => {
    let state = createSnakes(players(2))
    state = { ...state, finished: true }
    expect(() => rollSnakes(state, diceSeq(1))).toThrow()
  })
})

describe('find the letter', () => {
  it('scores a hit and keeps the turn order moving', () => {
    const state = createPartyState('letters', players(3), mulberry32(4))
    if (state.kind !== 'letters') throw new Error('wrong kind')
    const letter = state.word.split('').find((entry) => !state.revealed.includes(entry))!
    const next = guessLetter(state, letter)
    expect(next.revealed).toContain(letter)
    expect(next.seats[0].score).toBe(1)
    expect(next.turn).toBe(1)
    expect(next.hits).toBe(1)
  })

  it('counts a miss and rejects a repeated letter', () => {
    const state = createPartyState('letters', players(2), mulberry32(9))
    if (state.kind !== 'letters') throw new Error('wrong kind')
    const missing = 'ZQXJKV'.split('').find((letter) => !state.word.includes(letter))!
    const next = guessLetter(state, missing)
    expect(next.misses).toBe(1)
    expect(next.seats[0].score).toBe(0)
    expect(() => guessLetter(next, missing)).toThrow('already been guessed')
  })

  it('finishes with the top score when the word is found', () => {
    let state = createPartyState('letters', players(2), mulberry32(11))
    if (state.kind !== 'letters') throw new Error('wrong kind')
    const opened = state
    const letters = [...new Set(opened.word.split(''))].filter((letter) => !opened.guessed.includes(letter))
    for (const letter of letters) state = guessLetter(state, letter)
    expect(state.finished).toBe(true)
    expect(state.winners.length).toBeGreaterThan(0)
    expect(partyScores(state).some((entry) => entry.score > 0)).toBe(true)
  })
})

describe('memory match', () => {
  it('deals 16 cards with 8 pairs on the easy board', () => {
    const state = createMemory(players(4), mulberry32(3))
    expect(state.cards).toHaveLength(16)
    const counts = new Map<string, number>()
    for (const card of state.cards) counts.set(card.symbol, (counts.get(card.symbol) ?? 0) + 1)
    expect([...counts.values()].every((count) => count === 2)).toBe(true)
  })

  it('keeps the turn on a pair and scores it', () => {
    const state = createMemory(players(2), mulberry32(5))
    const first = 0
    const second = state.cards.findIndex((card, index) => index !== first && card.symbol === state.cards[first].symbol)
    let next = applyPartyAction(state, 'p0', { type: 'memory:flip', index: first }, mulberry32(1))
    next = applyPartyAction(next, 'p0', { type: 'memory:flip', index: second }, mulberry32(1))
    if (next.kind !== 'memory') throw new Error('wrong kind')
    expect(next.matched).toHaveLength(2)
    expect(next.seats[0].score).toBe(1)
    expect(next.turn).toBe(0)
  })

  it('passes the turn and shows the miss on a wrong pair', () => {
    const state = createMemory(players(2), mulberry32(6))
    const first = 0
    const second = state.cards.findIndex((card, index) => index !== first && card.symbol !== state.cards[first].symbol)
    let next = applyPartyAction(state, 'p0', { type: 'memory:flip', index: first }, mulberry32(1))
    next = applyPartyAction(next, 'p0', { type: 'memory:flip', index: second }, mulberry32(1))
    if (next.kind !== 'memory') throw new Error('wrong kind')
    expect(next.matched).toHaveLength(0)
    expect(next.peek).toEqual([first, second])
    expect(next.turn).toBe(1)
  })

  it('rejects a third flip and an already matched card', () => {
    const state = createMemory(players(2), mulberry32(7))
    const one = applyPartyAction(state, 'p0', { type: 'memory:flip', index: 0 }, mulberry32(1))
    expect(() => applyPartyAction(one, 'p0', { type: 'memory:flip', index: 0 }, mulberry32(1))).toThrow()
  })

  it('finishes when every pair is found', () => {
    let state = createMemory(players(2), mulberry32(8))
    if (state.kind !== 'memory') throw new Error('wrong kind')
    let guard = 0
    while (!state.finished && guard < 200) {
      guard += 1
      const playerId = state.seats[state.turn].id
      const open = state.cards
        .map((card, index) => ({ card, index }))
        .filter((entry) => !state.matched.includes(entry.index) && !state.flipped.includes(entry.index))
      if (open.length < 2) break
      const first = open[0]
      const partner = open.find(
        (entry) => entry.index !== first.index && entry.card.symbol === first.card.symbol,
      )
      // intentionally miss on some turns to exercise the pass path
      const second = guard % 3 === 0 ? open.find((entry) => entry.card.symbol !== first.card.symbol)! : partner!
      state = applyPartyAction(state, playerId, { type: 'memory:flip', index: first.index }, mulberry32(guard)) as MemoryState
      state = applyPartyAction(state, playerId, { type: 'memory:flip', index: second.index }, mulberry32(guard)) as MemoryState
    }
    expect(state.finished).toBe(true)
    expect(state.winners.length).toBeGreaterThan(0)
  })
})
