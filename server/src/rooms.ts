import {
  COLORS,
  GameError,
  MAX_PLAYERS,
  applyMove,
  chooseAbility,
  chooseMove,
  createGame,
  currentPlayer,
  mulberry32,
  rollDice,
  useAbility,
  type Color,
  type Difficulty,
} from '@twill/engine'
import { makeRoomCode, type Session } from './session'
import type { Room, RoomMode, RoomPlayer, RoomSnapshot } from './types'

export const rooms = new Map<string, Room>()

let notify: (room: Room) => void = () => undefined
export function setRoomNotifier(fn: (room: Room) => void): void {
  notify = fn
}

export function snapshot(room: Room): RoomSnapshot {
  return {
    code: room.code,
    mode: room.mode,
    hostId: room.hostId,
    players: room.players.map((p) => ({ ...p })),
    started: room.state !== null,
    state: room.state ? structuredClone(room.state) : null,
    round: room.round,
  }
}

function nextColor(room: Room): Color {
  const used = new Set(room.players.map((p) => p.color))
  return COLORS.find((color) => !used.has(color)) ?? COLORS[0]
}

const BOT_NAMES = ['Nyx', 'Vex', 'Orin', 'Sable', 'Kite', 'Mira']

function addBot(room: Room, difficulty: Difficulty): RoomPlayer {
  const taken = new Set(room.players.map((p) => p.name))
  const name = BOT_NAMES.find((candidate) => !taken.has(candidate)) ?? `Bot-${room.players.length + 1}`
  const bot: RoomPlayer = {
    id: `bot_${room.code}_${room.players.length}`,
    name,
    color: nextColor(room),
    isBot: true,
    difficulty,
    ready: true,
    connected: true,
  }
  room.players.push(bot)
  return bot
}

export function createRoom(
  mode: RoomMode,
  host: Session,
  options: { bots?: number; difficulty?: Difficulty } = {},
): Room {
  const code = makeRoomCode((candidate) => rooms.has(candidate))
  const room: Room = {
    code,
    mode,
    hostId: host.playerId,
    players: [],
    state: null,
    seed: Math.floor(Math.random() * 0x7fffffff),
    createdAt: Date.now(),
    botTimer: null,
    round: 1,
  }
  rooms.set(code, room)
  room.players.push({
    id: host.playerId,
    name: host.name,
    color: COLORS[0],
    isBot: false,
    difficulty: 'normal',
    ready: mode === 'quick' || mode === 'solo',
    connected: true,
  })
  for (let i = 0; i < (options.bots ?? 0); i += 1) addBot(room, options.difficulty ?? 'normal')
  return room
}

export function findRoom(code: string): Room | undefined {
  return rooms.get(code.trim().toUpperCase())
}

export function joinRoom(room: Room, session: Session): RoomPlayer {
  const existing = room.players.find((p) => p.id === session.playerId)
  if (existing) {
    existing.connected = true
    existing.name = session.name
    return existing
  }
  if (room.state !== null) throw new GameError('That match has already started')
  if (room.players.length >= MAX_PLAYERS) throw new GameError('That room is full')
  const player: RoomPlayer = {
    id: session.playerId,
    name: session.name,
    color: nextColor(room),
    isBot: false,
    difficulty: 'normal',
    ready: false,
    connected: true,
  }
  room.players.push(player)
  return player
}

export function removePlayer(room: Room, playerId: string): void {
  if (room.state !== null) {
    const player = room.players.find((p) => p.id === playerId)
    if (player) player.connected = false
    return
  }
  room.players = room.players.filter((p) => p.id !== playerId)
  if (room.players.length > 0 && room.hostId === playerId) {
    room.hostId = room.players.find((p) => !p.isBot)?.id ?? room.hostId
  }
  if (room.players.filter((p) => !p.isBot).length === 0) {
    destroyRoom(room.code)
  }
}

export function addBotToRoom(room: Room, difficulty: Difficulty): RoomPlayer {
  if (room.state !== null) throw new GameError('Cannot add bots mid-match')
  if (room.players.length >= MAX_PLAYERS) throw new GameError('The room is full')
  const bot = addBot(room, difficulty)
  notify(room)
  return bot
}

export function removeBotFromRoom(room: Room, botId: string): void {
  if (room.state !== null) throw new GameError('Cannot remove bots mid-match')
  room.players = room.players.filter((p) => !(p.isBot && p.id === botId))
  notify(room)
}

export function setReady(room: Room, playerId: string, ready: boolean): void {
  const player = room.players.find((p) => p.id === playerId)
  if (!player || player.isBot) throw new GameError('Unknown player')
  player.ready = ready
  notify(room)
}

export function canStart(room: Room): boolean {
  const humans = room.players.filter((p) => !p.isBot)
  return (
    room.players.length >= 2 &&
    humans.length >= 1 &&
    humans.every((p) => p.ready)
  )
}

export function startRoom(room: Room): void {
  if (room.state !== null) throw new GameError('Match already started')
  if (!canStart(room)) throw new GameError('All humans must be ready')
  room.state = createGame(
    room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: p.isBot,
      difficulty: p.difficulty,
    })),
  )
  notify(room)
  scheduleBot(room)
}

/** TWILL seats use the four table colours; a rematch rotates them. */
const TABLE_COLORS = COLORS.slice(0, 4) as Color[]

/**
 * Play again: any seated player can deal a fresh match after one finishes,
 * unlimited times. Seats and colours rotate so the next board is not the same.
 */
export function restartRoom(room: Room, playerId: string): void {
  if (!room.players.some((player) => player.id === playerId)) {
    throw new GameError('You are not in this match')
  }
  if (!room.state) return
  if (room.state.phase !== 'finished') throw new GameError('Finish this match first')
  if (room.botTimer) {
    clearTimeout(room.botTimer)
    room.botTimer = null
  }
  room.state = null
  room.round += 1
  room.seed = Math.floor(Math.random() * 0x7fffffff)
  if (room.players.length > 1) room.players = [...room.players.slice(1), room.players[0]]
  room.players = room.players.map((player, index) => ({
    ...player,
    color: TABLE_COLORS[(index + room.round) % TABLE_COLORS.length],
    ready: true,
  }))
  notify(room)
  try {
    startRoom(room)
  } catch {
    /* the table waits in the lobby */
  }
}

function botStep(room: Room): void {
  if (!room.state) return
  let state = room.state
  const rng = mulberry32((room.seed ^ (state.turnNumber * 2654435761) ^ state.seq) >>> 0)

  const opening = chooseAbility(state, rng)
  if (opening) state = useAbility(state, opening.ability, opening.pieceId)

  if (state.phase === 'roll') state = rollDice(state, rng)

  if (state.phase === 'move') {
    const boost = chooseAbility(state, rng)
    if (boost && !state.abilityUsed) state = useAbility(state, boost.ability, boost.pieceId)
    const move = chooseMove(state, rng)
    if (move) state = applyMove(state, move)
  }

  room.state = state
}

export function scheduleBot(room: Room): void {
  if (!room.state || room.state.phase === 'finished') return
  if (!currentPlayer(room.state).isBot) return
  if (room.botTimer !== null) return
  room.botTimer = setTimeout(() => {
    room.botTimer = null
    try {
      botStep(room)
    } catch (error) {
      console.error('[bot]', error)
      // Never leave a match wedged on a bot: force the turn over.
      if (room.state) room.state = { ...room.state, phase: room.state.phase === 'move' ? 'roll' : room.state.phase, dice: null }
    }
    notify(room)
    scheduleBot(room)
  }, 800)
}

export function destroyRoom(code: string): void {
  const room = rooms.get(code)
  if (!room) return
  if (room.botTimer) clearTimeout(room.botTimer)
  rooms.delete(code)
  notify(room)
}

export function applyGameAction(room: Room, playerId: string, action: () => void): void {
  if (!room.state) throw new GameError('The match has not started')
  if (room.state.phase === 'finished') throw new GameError('The match is over')
  if (currentPlayer(room.state).id !== playerId) throw new GameError('Wait for your turn')
  action()
  notify(room)
  scheduleBot(room)
}

export { GameError }
