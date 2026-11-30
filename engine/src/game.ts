import {
  GOAL,
  RING_SIZE,
  isSafeCell,
  isSlipstreamCell,
  isThreadCell,
  ringIndexFor,
} from './board'
import { rollValue } from './rng'
import {
  GameError,
  MAX_PLAYERS,
  MAX_THREADS,
  MIN_PLAYERS,
  PIECES_PER_PLAYER,
  type Ability,
  type GameState,
  type LogEntry,
  type Move,
  type Piece,
  type Player,
  type PlayerInput,
  type PlayerStats,
} from './types'

const LOG_LIMIT = 80

function clone(state: GameState): GameState {
  return structuredClone(state)
}

function emptyStats(): PlayerStats {
  return {
    rolls: 0,
    rollTotal: 0,
    sixes: 0,
    moves: 0,
    captures: 0,
    lost: 0,
    threadsEarned: 0,
    threadsSpent: 0,
    dash: 0,
    shield: 0,
    shift: 0,
  }
}

function statsOf(state: GameState, playerId: string): PlayerStats {
  state.stats[playerId] ??= emptyStats()
  return state.stats[playerId]
}

function pushLog(state: GameState, type: string, message: string, playerId?: string): void {
  state.seq += 1
  const entry: LogEntry = { id: state.seq, type, message }
  if (playerId) entry.playerId = playerId
  state.log.push(entry)
  if (state.log.length > LOG_LIMIT) {
    state.log.splice(0, state.log.length - LOG_LIMIT)
  }
}

export function playerIndexOf(state: GameState, playerId: string): number {
  const index = state.players.findIndex((p) => p.id === playerId)
  if (index === -1) throw new GameError(`Unknown player: ${playerId}`)
  return index
}

export function currentPlayer(state: GameState): Player {
  return state.players[state.turn]
}

/** Absolute ring cell of a piece, or null when it is in territory, a lane or finished. */
export function pieceRingCell(state: GameState, piece: Piece): number | null {
  if (piece.progress < 0 || piece.progress >= RING_SIZE) return null
  return ringIndexFor(playerIndexOf(state, piece.playerId), piece.progress)
}

export function piecesOf(state: GameState, playerId: string): Piece[] {
  return state.pieces.filter((p) => p.playerId === playerId)
}

export function finishedCount(state: GameState, playerId: string): number {
  return piecesOf(state, playerId).filter((p) => p.progress >= GOAL).length
}

export function createGame(inputs: PlayerInput[]): GameState {
  if (inputs.length < MIN_PLAYERS || inputs.length > MAX_PLAYERS) {
    throw new GameError(`TWILL needs ${MIN_PLAYERS}-${MAX_PLAYERS} players`)
  }
  const ids = new Set(inputs.map((i) => i.id))
  if (ids.size !== inputs.length) throw new GameError('Player ids must be unique')
  const colors = new Set(inputs.map((i) => i.color))
  if (colors.size !== inputs.length) throw new GameError('Player colours must be unique')

  const players: Player[] = inputs.map((input) => ({
    id: input.id,
    name: input.name,
    color: input.color,
    isBot: Boolean(input.isBot),
    difficulty: input.difficulty ?? 'normal',
    threads: 0,
    connected: true,
  }))

  const pieces: Piece[] = inputs.flatMap((input) =>
    Array.from({ length: PIECES_PER_PLAYER }, (_, k) => ({
      id: `${input.id}:${k}`,
      playerId: input.id,
      progress: -1,
      shielded: false,
    })),
  )

  const stats: Record<string, PlayerStats> = {}
  for (const input of inputs) stats[input.id] = emptyStats()

  const state: GameState = {
    players,
    pieces,
    stats,
    turn: 0,
    phase: 'roll',
    dice: null,
    dashBonus: 0,
    sixStreak: 0,
    abilityUsed: false,
    winner: null,
    turnNumber: 1,
    seq: 0,
    log: [],
  }
  pushLog(state, 'turn', `${players[0].name} opens the thread.`, players[0].id)
  return state
}

/** All legal moves for the acting player right now. */
export function computeMoves(state: GameState, playerId: string): Move[] {
  // A pending die is what enables moves; rollDice probes legality before switching the phase.
  if (state.phase === 'finished' || state.dice === null) return []
  const total = state.dice + state.dashBonus
  const moves: Move[] = []

  for (const piece of state.pieces) {
    if (piece.playerId !== playerId) continue
    if (piece.progress >= GOAL) continue

    if (piece.progress < 0) {
      // Launching always costs a 5 or a 6; THREAD DASH cannot be spent on a launch.
      if (state.dice === 5 || state.dice === 6) {
        moves.push({ pieceId: piece.id, from: -1, to: 0, kind: 'launch', steps: 0 })
      }
      continue
    }

    const to = piece.progress + total
    if (to > GOAL) continue // exact roll required to finish
    moves.push({
      pieceId: piece.id,
      from: piece.progress,
      to,
      kind: to === GOAL ? 'finish' : 'advance',
      steps: total,
    })
  }

  return moves
}

export function legalMoves(state: GameState): Move[] {
  if (state.phase === 'finished') return []
  return computeMoves(state, currentPlayer(state).id)
}

function grantThread(state: GameState, player: Player, amount: number, reason: string): void {
  if (player.threads >= MAX_THREADS) return
  const before = player.threads
  player.threads = Math.min(MAX_THREADS, player.threads + amount)
  const gained = player.threads - before
  if (gained <= 0) return
  statsOf(state, player.id).threadsEarned += gained
  pushLog(state, 'thread', `${player.name} gains a THREAD (${reason}).`, player.id)
}

function captureAt(state: GameState, mover: Piece, owner: Player, cell: number): void {
  for (const victim of state.pieces) {
    if (victim.playerId === mover.playerId) continue
    if (victim.progress < 0 || victim.progress >= RING_SIZE) continue
    const victimCell = ringIndexFor(playerIndexOf(state, victim.playerId), victim.progress)
    if (victimCell !== cell) continue
    if (victim.shielded) {
      pushLog(state, 'blocked', `${owner.name} hits a shielded piece.`, owner.id)
      continue
    }
    victim.progress = -1
    victim.shielded = false
    statsOf(state, owner.id).captures += 1
    statsOf(state, victim.playerId).lost += 1
    pushLog(state, 'capture', `${owner.name} cuts a rival piece back to its territory.`, owner.id)
    grantThread(state, owner, 1, 'capture')
  }
}

function resolveLanding(state: GameState, piece: Piece, allowSpecials: boolean): void {
  if (piece.progress < 0 || piece.progress >= RING_SIZE) return
  const index = playerIndexOf(state, piece.playerId)
  const owner = state.players[index]
  const cell = ringIndexFor(index, piece.progress)

  if (allowSpecials && isThreadCell(cell)) grantThread(state, owner, 1, 'thread space')
  if (!isSafeCell(cell)) captureAt(state, piece, owner, cell)

  if (allowSpecials && isSlipstreamCell(cell)) {
    const next = piece.progress + 1
    if (next < GOAL) {
      piece.progress = next
      pushLog(state, 'slipstream', `${owner.name} catches the slipstream.`, owner.id)
      if (next < RING_SIZE) {
        const nextCell = ringIndexFor(index, next)
        if (!isSafeCell(nextCell)) captureAt(state, piece, owner, nextCell)
      }
    }
  }
}

function checkVictory(state: GameState, player: Player): boolean {
  if (finishedCount(state, player.id) < PIECES_PER_PLAYER) return false
  state.winner = player.id
  state.phase = 'finished'
  state.dice = null
  pushLog(state, 'win', `${player.name} threads all three pieces home and wins!`, player.id)
  return true
}

function endTurn(state: GameState): void {
  state.turn = (state.turn + 1) % state.players.length
  state.phase = 'roll'
  state.dice = null
  state.dashBonus = 0
  state.abilityUsed = false
  state.sixStreak = 0
  state.turnNumber += 1

  const next = currentPlayer(state)
  for (const piece of state.pieces) {
    if (piece.playerId === next.id) piece.shielded = false
  }
  pushLog(state, 'turn', `${next.name}'s turn.`, next.id)
}

/** Server-authoritative dice roll. `rng` is injected so games stay deterministic and testable. */
export function rollDice(state: GameState, rng: () => number): GameState {
  if (state.phase !== 'roll') throw new GameError('It is not time to roll')
  const s = clone(state)
  const player = currentPlayer(s)
  const value = rollValue(rng)

  s.dice = value
  s.dashBonus = 0
  const rollStats = statsOf(s, player.id)
  rollStats.rolls += 1
  rollStats.rollTotal += value
  if (value === 6) rollStats.sixes += 1
  pushLog(s, 'roll', `${player.name} rolls ${value}.`, player.id)

  if (value === 6) {
    s.sixStreak += 1
    grantThread(s, player, 1, 'rolled a six')
    if (s.sixStreak >= 3) {
      pushLog(s, 'burn', `Three sixes in a row — ${player.name} loses the turn.`, player.id)
      endTurn(s)
      return s
    }
  } else {
    s.sixStreak = 0
  }

  if (computeMoves(s, player.id).length === 0) {
    pushLog(s, 'skip', `${player.name} has no legal move.`, player.id)
    endTurn(s)
    return s
  }

  s.phase = 'move'
  return s
}

export function applyMove(state: GameState, move: { pieceId: string; to: number }): GameState {
  if (state.phase !== 'move') throw new GameError('No move is pending')
  const actor = currentPlayer(state)
  const legal = computeMoves(state, actor.id)
  const found = legal.find((m) => m.pieceId === move.pieceId && m.to === move.to)
  if (!found) throw new GameError('Illegal move')

  const s = clone(state)
  const piece = s.pieces.find((p) => p.id === found.pieceId)
  const owner = s.players.find((p) => p.id === actor.id)
  if (!piece || !owner) throw new GameError('Corrupt game state')

  statsOf(s, owner.id).moves += 1

  if (found.kind === 'launch') {
    piece.progress = 0
    pushLog(s, 'launch', `${owner.name} launches a piece onto the thread.`, owner.id)
    resolveLanding(s, piece, true)
  } else {
    piece.progress = found.to
    if (found.to === GOAL) {
      pushLog(s, 'finish', `${owner.name} brings a piece home.`, owner.id)
    } else {
      resolveLanding(s, piece, true)
    }
  }

  s.dashBonus = 0
  if (checkVictory(s, owner)) return s

  if (s.dice === 6) {
    s.phase = 'roll'
    s.dice = null
    pushLog(s, 'extra', `${owner.name} rolled a six and rolls again.`, owner.id)
    return s
  }

  endTurn(s)
  return s
}

export function useAbility(state: GameState, ability: Ability, pieceId?: string): GameState {
  if (state.phase === 'finished') throw new GameError('The game is over')
  const s = clone(state)
  const player = currentPlayer(s)
  if (player.threads < 1) throw new GameError('You have no THREADS to spend')
  if (s.abilityUsed) throw new GameError('One ability per turn')

  if (ability === 'dash') {
    if (s.phase !== 'move') throw new GameError('THREAD DASH needs a pending move')
    player.threads -= 1
    const stats = statsOf(s, player.id)
    stats.threadsSpent += 1
    stats.dash += 1
    s.dashBonus += 2
    s.abilityUsed = true
    pushLog(s, 'ability', `${player.name} spends a THREAD on THREAD DASH (+2 steps).`, player.id)
    return s
  }

  if (ability === 'shield') {
    const piece = s.pieces.find((p) => p.id === pieceId && p.playerId === player.id)
    if (!piece || piece.progress < 0 || piece.progress >= GOAL) {
      throw new GameError('Choose one of your pieces that is on the board')
    }
    player.threads -= 1
    const stats = statsOf(s, player.id)
    stats.threadsSpent += 1
    stats.shield += 1
    piece.shielded = true
    s.abilityUsed = true
    pushLog(s, 'ability', `${player.name} weaves a THREAD SHIELD.`, player.id)
    return s
  }

  const target = s.pieces.find((p) => p.id === pieceId)
  if (!target || target.playerId === player.id) throw new GameError('Choose a rival piece')
  if (target.progress < 0 || target.progress >= RING_SIZE) {
    throw new GameError('Rival piece must be on the ring')
  }
  if (target.shielded) throw new GameError('That piece is shielded')
  player.threads -= 1
  const stats = statsOf(s, player.id)
  stats.threadsSpent += 1
  stats.shift += 1
  target.progress = Math.max(0, target.progress - 3)
  s.abilityUsed = true
  pushLog(s, 'ability', `${player.name} uses THREAD SHIFT to pull a rival back.`, player.id)
  return s
}

/** True when it is a bot's turn and a bot decision is expected. */
export function awaitingBot(state: GameState): boolean {
  if (state.phase === 'finished') return false
  return currentPlayer(state).isBot
}
