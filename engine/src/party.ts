/**
 * TWILL party games: three short group games that share one room model.
 *
 * Every function here is pure and server-authoritative: the server owns the
 * state, validates the action and only then broadcasts. The client renders what
 * it is given and never rolls, reveals or scores on its own.
 *
 * Games: Snakes & Ladders, Find the Letter, Memory Match — each 2-6 players,
 * with an easy or hard board and an optional two-team mode.
 */
import { GameError, type Color } from './types'

export const PARTY_MAX_PLAYERS = 6
export const PARTY_MIN_PLAYERS = 2

export type PartyKind = 'snakes' | 'letters' | 'memory'
export const PARTY_KINDS: readonly PartyKind[] = ['snakes', 'letters', 'memory']

export function isPartyKind(value: unknown): value is PartyKind {
  return value === 'snakes' || value === 'letters' || value === 'memory'
}

/** Easy boards are gentler: shorter words, fewer snakes, fewer cards. */
export type PartyDifficulty = 'easy' | 'hard'
export const PARTY_DIFFICULTIES: readonly PartyDifficulty[] = ['easy', 'hard']

export function isPartyDifficulty(value: unknown): value is PartyDifficulty {
  return value === 'easy' || value === 'hard'
}

export interface PartyOptions {
  difficulty: PartyDifficulty
  /** Teams is only ever offered in a private room, never in quick play. */
  teams: boolean
}

export const DEFAULT_PARTY_OPTIONS: PartyOptions = { difficulty: 'easy', teams: false }

/** One unique icon per player: nobody can pick an icon somebody already holds. */
export const PARTY_ICONS = ['fox', 'panda', 'owl', 'octopus', 'lion', 'frog', 'penguin', 'koala'] as const
export type PartyIcon = (typeof PARTY_ICONS)[number]

export const PARTY_ICON_EMOJI: Record<PartyIcon, string> = {
  fox: '🦊',
  panda: '🐼',
  owl: '🦉',
  octopus: '🐙',
  lion: '🦁',
  frog: '🐸',
  penguin: '🐧',
  koala: '🐨',
}

export const PARTY_ICON_LABEL: Record<PartyIcon, string> = {
  fox: 'Fox',
  panda: 'Panda',
  owl: 'Owl',
  octopus: 'Octopus',
  lion: 'Lion',
  frog: 'Frog',
  penguin: 'Penguin',
  koala: 'Koala',
}

export const PARTY_INFO: Record<PartyKind, { name: string; tagline: string; players: string; accent: string }> = {
  snakes: {
    name: 'Snakes & Ladders',
    tagline: 'Roll, climb the ladders and dodge the snakes — first to 100 wins.',
    players: '2–6 players',
    accent: '#2fe6a1',
  },
  letters: {
    name: 'Find the Letter',
    tagline: 'Everyone guesses a letter in turn and reveals the secret word.',
    players: '2–6 players',
    accent: '#3aa7ff',
  },
  memory: {
    name: 'Memory Match',
    tagline: 'Flip two cards, keep a pair and go again — most pairs wins.',
    players: '2–6 players',
    accent: '#ffb938',
  },
}

export interface PartyLogEntry {
  id: number
  message: string
}

export interface PartyPlayerInput {
  id: string
  name: string
  color: Color
  seat: number
  icon?: PartyIcon
  /** 0 or 1; ignored unless the room plays in teams */
  team?: number
}

export interface PartyPlayerScore {
  id: string
  name: string
  color: Color
  seat: number
  icon: PartyIcon
  team: number
  score: number
  detail: string
}

interface PartyBase {
  kind: PartyKind
  players: PartyPlayerInput[]
  difficulty: PartyDifficulty
  teams: boolean
  turn: number
  turnNumber: number
  finished: boolean
  /** ids of the winner(s); with teams this is every member of the winning team */
  winners: string[]
  seq: number
  log: PartyLogEntry[]
}

function iconFor(player: PartyPlayerInput, index: number): PartyIcon {
  return player.icon ?? PARTY_ICONS[index % PARTY_ICONS.length]
}

/* ------------------------------------------------------------------ snakes */

export const SNAKES_LAST_CELL = 100

export const LADDERS: Readonly<Record<number, number>> = {
  3: 22,
  8: 30,
  20: 41,
  28: 77,
  36: 44,
  50: 67,
  71: 90,
  80: 99,
}

export const SNAKES: Readonly<Record<number, number>> = {
  17: 4,
  32: 10,
  48: 26,
  62: 18,
  88: 24,
  95: 56,
  98: 78,
}

/** Easy boards keep the ladders and only the gentler snakes. */
export const EASY_SNAKES: Readonly<Record<number, number>> = {
  32: 10,
  62: 18,
  88: 24,
}

export function snakesFor(difficulty: PartyDifficulty): Readonly<Record<number, number>> {
  return difficulty === 'easy' ? EASY_SNAKES : SNAKES
}

export interface SnakesSeat {
  id: string
  pos: number
  rolls: number
}

export interface SnakesState extends PartyBase {
  kind: 'snakes'
  seats: SnakesSeat[]
  dice: number | null
  lastMove: { seatId: string; from: number; to: number; snake: boolean; ladder: boolean } | null
}

function clampPosition(value: number): number {
  return Math.max(0, Math.min(SNAKES_LAST_CELL, Math.round(value)))
}

function seatName(state: { players: PartyPlayerInput[] }, id: string): string {
  return state.players.find((player) => player.id === id)?.name ?? 'Player'
}

function teamOfPlayer(state: PartyBase, id: string): number {
  return state.players.find((player) => player.id === id)?.team ?? 0
}

function teamMembers(state: PartyBase, team: number): string[] {
  return state.players.filter((player) => (player.team ?? 0) === team).map((player) => player.id)
}

/** Applies a roll for the current seat. */
export function rollSnakes(state: SnakesState, rng: () => number): SnakesState {
  if (state.finished) throw new GameError('That game is already over')
  const seat = state.seats[state.turn]
  const dice = 1 + Math.floor(rng() * 6)
  const from = seat.pos
  const target = from + dice
  const boardSnakes = snakesFor(state.difficulty)
  const log: PartyLogEntry[] = []
  let seq = state.seq
  const say = (message: string) => {
    seq += 1
    log.push({ id: seq, message })
  }

  say(`${seatName(state, seat.id)} rolled ${dice}`)

  let to = from
  if (target > SNAKES_LAST_CELL && state.difficulty === 'hard') {
    say(`${seatName(state, seat.id)} needs exactly ${SNAKES_LAST_CELL - from} to finish`)
  } else {
    to = Math.min(SNAKES_LAST_CELL, target)
    if (LADDERS[to] !== undefined) {
      const up = LADDERS[to]
      say(`Ladder! ${seatName(state, seat.id)} climbs ${to} → ${up}`)
      to = up
    } else if (boardSnakes[to] !== undefined) {
      const down = boardSnakes[to]
      say(`Snake! ${seatName(state, seat.id)} slides ${to} → ${down}`)
      to = down
    } else {
      say(`${seatName(state, seat.id)} moves to ${to}`)
    }
  }

  const seats = state.seats.map((entry, index) =>
    index === state.turn ? { ...entry, pos: clampPosition(to), rolls: entry.rolls + 1 } : entry,
  )

  const won = seats[state.turn].pos === SNAKES_LAST_CELL
  if (won) {
    if (state.teams) {
      say(`${seatName(state, seat.id)} reaches 100 — Team ${teamOfPlayer(state, seat.id) + 1} wins!`)
    } else {
      say(`${seatName(state, seat.id)} reaches 100 and wins!`)
    }
  }

  const nextTurn = won ? state.turn : (state.turn + 1) % state.seats.length
  const winners = won
    ? state.teams
      ? teamMembers(state, teamOfPlayer(state, seat.id))
      : [seat.id]
    : state.winners

  return {
    ...state,
    seats,
    dice,
    lastMove: {
      seatId: seat.id,
      from,
      to: seats[state.turn].pos,
      snake: boardSnakes[target] !== undefined,
      ladder: LADDERS[target] !== undefined,
    },
    turn: nextTurn,
    turnNumber: state.turnNumber + 1,
    finished: won || state.finished,
    winners,
    seq,
    log: [...state.log, ...log].slice(-40),
  }
}

/* ----------------------------------------------------------------- letters */

export const SECRET_WORDS = [
  'THREAD',
  'MIRROR',
  'GARDEN',
  'ROCKET',
  'CANDLE',
  'MONKEY',
  'SILVER',
  'PIRATE',
  'BASKET',
  'WALNUT',
  'ORBIT',
  'TUNNEL',
] as const

export const HARD_WORDS = [
  'LANTERN',
  'COMPASS',
  'HARBOUR',
  'WHISPER',
  'GLACIER',
  'ORCHARD',
  'JOURNEY',
  'ECLIPSE',
  'HORIZON',
  'VILLAGE',
] as const

export const LETTER_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

export function wordsFor(difficulty: PartyDifficulty): readonly string[] {
  return difficulty === 'easy' ? SECRET_WORDS : HARD_WORDS
}

export interface LettersSeat {
  id: string
  score: number
  found: string[]
}

export interface LettersState extends PartyBase {
  kind: 'letters'
  seats: LettersSeat[]
  word: string
  guessed: string[]
  /** letters of the word that have been found */
  revealed: string[]
  hits: number
  misses: number
}

export function createLetters(
  players: PartyPlayerInput[],
  rng: () => number,
  options: PartyOptions = DEFAULT_PARTY_OPTIONS,
): LettersState {
  const pool = wordsFor(options.difficulty)
  const word = pool[Math.floor(rng() * pool.length)] ?? pool[0]
  // The easy board starts with the first letter already revealed.
  const opening = options.difficulty === 'easy' ? [word[0]] : []
  return {
    kind: 'letters',
    players: players.map((player) => ({ ...player })),
    difficulty: options.difficulty,
    teams: options.teams,
    seats: players.map((player) => ({ id: player.id, score: 0, found: [] })),
    word,
    guessed: opening,
    revealed: opening,
    hits: 0,
    misses: 0,
    turn: 0,
    turnNumber: 0,
    finished: false,
    winners: [],
    seq: 0,
    log: [],
  }
}

export function wordMask(state: LettersState): string {
  return state.word
    .split('')
    .map((letter) => (state.revealed.includes(letter) ? letter : '•'))
    .join('')
}

function winnersByScore(state: PartyBase, scoreOf: (id: string) => number, withTeams: boolean): string[] {
  if (withTeams) {
    const teams = [...new Set(state.players.map((player) => player.team ?? 0))]
    const totals = teams.map((team) => ({
      team,
      total: state.players.filter((player) => (player.team ?? 0) === team).reduce((sum, player) => sum + scoreOf(player.id), 0),
    }))
    const best = Math.max(...totals.map((entry) => entry.total))
    return totals
      .filter((entry) => entry.total === best)
      .flatMap((entry) => teamMembers(state, entry.team))
  }
  const best = Math.max(...state.players.map((player) => scoreOf(player.id)))
  return state.players.filter((player) => scoreOf(player.id) === best).map((player) => player.id)
}

/** One letter guess. */
export function guessLetter(state: LettersState, letterInput: string): LettersState {
  if (state.finished) throw new GameError('That game is already over')
  const letter = String(letterInput ?? '').trim().toUpperCase()
  if (!/^[A-Z]$/.test(letter)) throw new GameError('Pick one letter from A to Z')
  if (state.guessed.includes(letter)) throw new GameError(`${letter} has already been guessed`)

  const seat = state.seats[state.turn]
  const inWord = state.word.includes(letter)
  const log: PartyLogEntry[] = []
  let seq = state.seq
  const say = (message: string) => {
    seq += 1
    log.push({ id: seq, message })
  }

  const seats = state.seats.map((entry) =>
    entry.id === seat.id
      ? { ...entry, score: entry.score + (inWord ? 1 : 0), found: inWord ? [...entry.found, letter] : entry.found }
      : entry,
  )
  const revealed = inWord ? [...state.revealed, letter] : state.revealed
  const solved = state.word.split('').every((char) => revealed.includes(char))

  if (inWord) {
    say(`${seatName(state, seat.id)} found ${letter}`)
    if (solved) {
      const winners = winnersByScore(
        state,
        (id) => seats.find((entry) => entry.id === id)?.score ?? 0,
        state.teams,
      )
      say(`The word was ${state.word}`)
      return {
        ...state,
        seats,
        revealed,
        guessed: [...state.guessed, letter],
        hits: state.hits + 1,
        turn: state.turn,
        turnNumber: state.turnNumber + 1,
        finished: true,
        winners,
        seq,
        log: [...state.log, ...log].slice(-40),
      }
    }
  } else {
    say(`${seatName(state, seat.id)} missed ${letter}`)
  }

  return {
    ...state,
    seats,
    revealed,
    guessed: [...state.guessed, letter],
    hits: state.hits + (inWord ? 1 : 0),
    misses: state.misses + (inWord ? 0 : 1),
    turn: state.turn + 1 >= state.seats.length ? 0 : state.turn + 1,
    turnNumber: state.turnNumber + 1,
    seq,
    log: [...state.log, ...log].slice(-40),
  }
}

/* ------------------------------------------------------------------ memory */

export const MEMORY_SYMBOLS = [
  '★',
  '●',
  '▲',
  '■',
  '◆',
  '✦',
  '☾',
  '☀',
  '♣',
  '♠',
  '❖',
  '✚',
  '♦',
  '♡',
  '☂',
] as const

/** Easy boards are short (8 pairs), hard boards use every symbol (15 pairs). */
export const MEMORY_PAIRS: Record<PartyDifficulty, number> = { easy: 8, hard: MEMORY_SYMBOLS.length }

export interface MemoryCard {
  id: number
  symbol: string
}

export interface MemorySeat {
  id: string
  score: number
}

export interface MemoryState extends PartyBase {
  kind: 'memory'
  seats: MemorySeat[]
  cards: MemoryCard[]
  /** cards currently face up and waiting to be judged */
  flipped: number[]
  /** indices of the pair that was just judged as a miss, shown for one beat */
  peek: number[]
  matched: number[]
  pairs: number
}

export function createMemory(
  players: PartyPlayerInput[],
  rng: () => number,
  options: PartyOptions = DEFAULT_PARTY_OPTIONS,
): MemoryState {
  const pairs = MEMORY_PAIRS[options.difficulty]
  const deck: MemoryCard[] = []
  MEMORY_SYMBOLS.slice(0, pairs).forEach((symbol, index) => {
    deck.push({ id: index * 2, symbol })
    deck.push({ id: index * 2 + 1, symbol })
  })
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const swap = deck[i]
    deck[i] = deck[j]
    deck[j] = swap
  }
  return {
    kind: 'memory',
    players: players.map((player) => ({ ...player })),
    difficulty: options.difficulty,
    teams: options.teams,
    seats: players.map((player) => ({ id: player.id, score: 0 })),
    cards: deck.map((card) => ({ ...card })),
    flipped: [],
    peek: [],
    matched: [],
    pairs,
    turn: 0,
    turnNumber: 0,
    finished: false,
    winners: [],
    seq: 0,
    log: [],
  }
}

export function flipCard(state: MemoryState, indexInput: number): MemoryState {
  if (state.finished) throw new GameError('That game is already over')
  const index = Number(indexInput)
  if (!Number.isInteger(index) || index < 0 || index >= state.cards.length) throw new GameError('No card there')
  if (state.matched.includes(index)) throw new GameError('That pair is already found')
  if (state.flipped.includes(index)) throw new GameError('That card is already face up')
  if (state.flipped.length >= 2) throw new GameError('Wait for the next turn')

  const seat = state.seats[state.turn]
  const log: PartyLogEntry[] = []
  let seq = state.seq
  const say = (message: string) => {
    seq += 1
    log.push({ id: seq, message })
  }

  const flipped = [...state.flipped, index]

  if (flipped.length < 2) {
    return { ...state, flipped, peek: [], seq, log: state.log }
  }

  const [first, second] = flipped
  const isMatch = state.cards[first].symbol === state.cards[second].symbol

  if (isMatch) {
    const matched = [...state.matched, first, second]
    const seats = state.seats.map((entry) => (entry.id === seat.id ? { ...entry, score: entry.score + 1 } : entry))
    say(`${seatName(state, seat.id)} pairs ${state.cards[first].symbol}`)
    const solved = matched.length >= state.cards.length
    if (solved) {
      const winners = winnersByScore(
        state,
        (id) => seats.find((entry) => entry.id === id)?.score ?? 0,
        state.teams,
      )
      say(`${seatName(state, seat.id)} clears the last pair!`)
      return {
        ...state,
        seats,
        matched,
        flipped: [],
        peek: [],
        turn: state.turn,
        turnNumber: state.turnNumber + 1,
        finished: true,
        winners,
        seq,
        log: [...state.log, ...log].slice(-40),
      }
    }
    return {
      ...state,
      seats,
      matched,
      flipped: [],
      peek: [],
      turn: state.turn,
      turnNumber: state.turnNumber + 1,
      seq,
      log: [...state.log, ...log].slice(-40),
    }
  }

  say(`${seatName(state, seat.id)} missed`)
  return {
    ...state,
    flipped: [],
    peek: [first, second],
    turn: state.turn + 1 >= state.seats.length ? 0 : state.turn + 1,
    turnNumber: state.turnNumber + 1,
    seq,
    log: [...state.log, ...log].slice(-40),
  }
}

/* ------------------------------------------------------------------ shared */

export type PartyState = SnakesState | LettersState | MemoryState

export type PartyAction =
  | { type: 'snakes:roll' }
  | { type: 'letters:guess'; letter: string }
  | { type: 'memory:flip'; index: number }

export function createSnakes(
  players: PartyPlayerInput[],
  options: PartyOptions = DEFAULT_PARTY_OPTIONS,
): SnakesState {
  return {
    kind: 'snakes',
    players: players.map((player) => ({ ...player })),
    difficulty: options.difficulty,
    teams: options.teams,
    seats: players.map((player) => ({ id: player.id, pos: 0, rolls: 0 })),
    dice: null,
    lastMove: null,
    turn: 0,
    turnNumber: 0,
    finished: false,
    winners: [],
    seq: 0,
    log: [],
  }
}

export function createPartyState(
  kind: PartyKind,
  players: PartyPlayerInput[],
  rng: () => number,
  options: PartyOptions = DEFAULT_PARTY_OPTIONS,
): PartyState {
  if (players.length < PARTY_MIN_PLAYERS) throw new GameError('You need at least two players')
  if (players.length > PARTY_MAX_PLAYERS) throw new GameError('That game takes at most six players')
  // Teams alternate A/B around the table, so an odd table cannot be split evenly.
  if (options.teams && players.length % 2 !== 0) throw new GameError('Team mode needs an even number of players')
  switch (kind) {
    case 'snakes':
      return createSnakes(players, options)
    case 'letters':
      return createLetters(players, rng, options)
    case 'memory':
      return createMemory(players, rng, options)
  }
}

export function activePlayerId(state: PartyState): string {
  const seat = state.seats[state.turn]
  return seat ? seat.id : state.players[0]?.id ?? ''
}

export function applyPartyAction(
  state: PartyState,
  playerId: string,
  action: PartyAction,
  rng: () => number,
): PartyState {
  if (state.finished) throw new GameError('That game is already over')
  if (activePlayerId(state) !== playerId) throw new GameError('Wait for your turn')
  if (action.type === 'snakes:roll') {
    if (state.kind !== 'snakes') throw new GameError('That move does not belong to this game')
    return rollSnakes(state, rng)
  }
  if (action.type === 'letters:guess') {
    if (state.kind !== 'letters') throw new GameError('That move does not belong to this game')
    return guessLetter(state, action.letter)
  }
  if (action.type === 'memory:flip') {
    if (state.kind !== 'memory') throw new GameError('That move does not belong to this game')
    return flipCard(state, action.index)
  }
  throw new GameError('Unknown move')
}

/**
 * A legal move for whoever is on turn. Used by the server to play a bot seat
 * and by the local page, so no client ever invents a move of its own. A bot only
 * remembers the last two cards it saw, exactly like a player at the table.
 */
export function partyBotAction(state: PartyState, rng: () => number): PartyAction | null {
  if (state.finished) return null
  if (state.kind === 'snakes') return { type: 'snakes:roll' }
  if (state.kind === 'letters') {
    const left = LETTER_ALPHABET.split('').filter((letter) => !state.guessed.includes(letter))
    if (left.length === 0) return null
    const pick = left[Math.floor(rng() * left.length)] ?? left[0]
    return { type: 'letters:guess', letter: pick }
  }
  const open = state.flipped
  const available = state.cards
    .map((_, index) => index)
    .filter((index) => !state.matched.includes(index) && !open.includes(index))
  if (available.length === 0) return null
  const remembered = state.peek.filter((index) => !state.matched.includes(index) && !open.includes(index))
  if (open.length === 1) {
    const faceUp = state.cards[open[0]]?.symbol
    const mate = remembered.find((index) => state.cards[index]?.symbol === faceUp)
    if (mate !== undefined) return { type: 'memory:flip', index: mate }
  } else if (remembered.length === 2 && state.cards[remembered[0]]?.symbol === state.cards[remembered[1]]?.symbol) {
    return { type: 'memory:flip', index: remembered[Math.floor(rng() * remembered.length)] ?? remembered[0] }
  }
  const pick = available[Math.floor(rng() * available.length)]
  return pick === undefined ? null : { type: 'memory:flip', index: pick }
}

/**
 * Hands the turn to the next seat without a move. Used when a player drops out
 * mid-game so the rest of the table is never stuck waiting on a closed socket.
 */
export function skipTurn(state: PartyState): PartyState {
  if (state.finished || state.players.length === 0) return state
  const turn = state.turn + 1 >= state.players.length ? 0 : state.turn + 1
  if (state.kind === 'memory') return { ...state, turn, flipped: [], peek: [] }
  return { ...state, turn }
}

/** Scoreboard in seat order, used by the lobby, side panel and match report. */
export function partyScores(state: PartyState): PartyPlayerScore[] {
  return state.players.map((player, index) => {
    const base = {
      id: player.id,
      name: player.name,
      color: player.color,
      seat: player.seat,
      icon: iconFor(player, index),
      team: player.team ?? 0,
    }
    if (state.kind === 'snakes') {
      const seat = state.seats.find((entry) => entry.id === player.id)
      return { ...base, score: seat?.pos ?? 0, detail: `${seat?.pos ?? 0} / 100` }
    }
    if (state.kind === 'letters') {
      const seat = state.seats.find((entry) => entry.id === player.id)
      return { ...base, score: seat?.score ?? 0, detail: `${seat?.score ?? 0} found` }
    }
    const seat = state.seats.find((entry) => entry.id === player.id)
    return { ...base, score: seat?.score ?? 0, detail: `${seat?.score ?? 0} pairs` }
  })
}

/** Team totals for the standings panel and the result banner. */
export function teamScores(state: PartyState): Array<{ team: number; score: number; ids: string[] }> {
  const scores = partyScores(state)
  const teams = [...new Set(scores.map((entry) => entry.team))].sort((a, b) => a - b)
  return teams.map((team) => {
    const members = scores.filter((entry) => entry.team === team)
    return {
      team,
      score: members.reduce((sum, entry) => sum + entry.score, 0),
      ids: members.map((entry) => entry.id),
    }
  })
}

export function playerIcon(state: PartyState, playerId: string): PartyIcon {
  const index = state.players.findIndex((player) => player.id === playerId)
  const player = state.players[index]
  return player ? iconFor(player, index) : PARTY_ICONS[0]
}

export function turnLabel(state: PartyState): string {
  const seat = state.players[state.turn]
  return seat ? seat.name : ''
}
