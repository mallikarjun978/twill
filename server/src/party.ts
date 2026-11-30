import {
  COLORS,
  DEFAULT_PARTY_OPTIONS,
  GameError,
  PARTY_ICONS,
  PARTY_MAX_PLAYERS,
  PARTY_MIN_PLAYERS,
  applyPartyAction,
  createPartyState,
  isPartyDifficulty,
  mulberry32,
  partyBotAction,
  skipTurn,
  type Color,
  type PartyAction,
  type PartyDifficulty,
  type PartyIcon,
  type PartyKind,
  type PartyOptions,
  type PartyPlayerInput,
  type PartyState,
} from '@twill/engine'
import { makeRoomCode, type Session } from './session'
import { rooms as gameRooms } from './rooms'

/**
 * Party rooms: the three short group games (snakes, letters, memory) live in
 * their own map so the original TWILL room and match flow is untouched. Codes
 * are still checked against both maps, so a code always means one thing.
 *
 * Every party room is a private room: opened by a host, joined by code or link.
 * Team mode and the easy/hard board are only offered here.
 */
export const partyRooms = new Map<string, PartyRoom>()

export interface PartySeat {
  id: string
  name: string
  color: Color
  seat: number
  icon: PartyIcon
  connected: boolean
  /** A bot seat plays itself; it never disconnects and never chats. */
  bot?: boolean
}

/** Bot rivals for the "Play with AI" option, same names as the solo tables. */
const BOT_NAMES = ['Nyx', 'Vex', 'Orin', 'Sable', 'Kite', 'Mira']

export interface PartyChatMessage {
  id: number
  playerId: string
  name: string
  text: string
  at: number
}

export interface PartyRoom {
  code: string
  kind: PartyKind
  hostId: string
  players: PartySeat[]
  state: PartyState | null
  seed: number
  createdAt: number
  options: PartyOptions
  chat: PartyChatMessage[]
  chatSeq: number
  /** Rounds played at this table; every rematch bumps it. */
  round: number
  /** Rotates the table's palette so a rematch never looks the same. */
  theme: number
}

export interface PartySnapshot {
  code: string
  kind: PartyKind
  hostId: string
  players: PartySeat[]
  started: boolean
  state: PartyState | null
  options: PartyOptions
  chat: PartyChatMessage[]
  round: number
  theme: number
}

let notify: (room: PartyRoom) => void = () => undefined
export function setPartyNotifier(fn: (room: PartyRoom) => void): void {
  notify = fn
}

/**
 * Hides what a player must not see: the unsolved word and the faces of cards
 * that are still face down. The rules still run on the full server state.
 */
function publicState(state: PartyState): PartyState {
  const copy = structuredClone(state)
  if (copy.kind === 'letters' && !copy.finished) {
    copy.word = copy.word
      .split('')
      .map((letter) => (copy.revealed.includes(letter) ? letter : '•'))
      .join('')
  }
  if (copy.kind === 'memory') {
    copy.cards = copy.cards.map((card, index) =>
      copy.flipped.includes(index) || copy.peek.includes(index) || copy.matched.includes(index)
        ? card
        : { ...card, symbol: '' },
    )
  }
  return copy
}

export function partySnapshot(room: PartyRoom): PartySnapshot {
  return {
    code: room.code,
    kind: room.kind,
    hostId: room.hostId,
    players: room.players.map((player) => ({ ...player })),
    started: room.state !== null,
    state: room.state ? publicState(room.state) : null,
    options: { ...room.options },
    chat: room.chat.map((message) => ({ ...message })),
    round: room.round,
    theme: room.theme,
  }
}

/**
 * Rotates the seating after a round: everyone moves one place around the table,
 * takes a new colour and a different animal, so the next game looks new.
 */
function rotateSeats(room: PartyRoom): void {
  if (room.players.length > 1) room.players = [...room.players.slice(1), room.players[0]]
  const offset = room.round
  room.players = room.players.map((player, index) => ({
    ...player,
    seat: index,
    color: COLORS[(index + offset) % COLORS.length],
    icon: PARTY_ICONS[(index + offset) % PARTY_ICONS.length],
  }))
}

function freeColor(room: PartyRoom): Color {
  const used = new Set(room.players.map((player) => player.color))
  return COLORS.find((color) => !used.has(color)) ?? COLORS[0]
}

/** Every seat gets the next unused icon, so two players never look alike. */
export function freeIcon(room: PartyRoom, exceptPlayerId?: string): PartyIcon {
  const used = new Set(room.players.filter((player) => player.id !== exceptPlayerId).map((player) => player.icon))
  return PARTY_ICONS.find((icon) => !used.has(icon)) ?? PARTY_ICONS[0]
}

export function createPartyRoom(
  kind: PartyKind,
  host: Session,
  options: Partial<PartyOptions> & { bots?: number } = {},
): PartyRoom {
  const code = makeRoomCode((candidate) => partyRooms.has(candidate) || gameRooms.has(candidate))
  const room: PartyRoom = {
    code,
    kind,
    hostId: host.playerId,
    players: [],
    state: null,
    seed: Math.floor(Math.random() * 0x7fffffff),
    createdAt: Date.now(),
    options: {
      difficulty: isPartyDifficulty(options.difficulty) ? options.difficulty : DEFAULT_PARTY_OPTIONS.difficulty,
      teams: options.teams === true,
    },
    chat: [],
    chatSeq: 0,
    round: 1,
    theme: 0,
  }
  partyRooms.set(code, room)
  joinPartyRoom(room, host)
  const bots = Math.max(0, Math.min(PARTY_MAX_PLAYERS - 1, Math.floor(Number(options.bots ?? 0))))
  for (let index = 0; index < bots; index += 1) addPartyBot(room)
  return room
}

/** Fills the next free seat with a bot, in the lobby only. */
export function addPartyBot(room: PartyRoom): PartySeat {
  if (room.state !== null) throw new GameError('Bots can only join before the game starts')
  if (room.players.length >= PARTY_MAX_PLAYERS) throw new GameError('That table is full (6 seats)')
  const count = room.players.filter((player) => player.bot).length
  const seat: PartySeat = {
    id: `bot:${room.code}:${count + 1}`,
    name: BOT_NAMES[count % BOT_NAMES.length],
    color: freeColor(room),
    seat: room.players.length,
    icon: freeIcon(room),
    connected: true,
    bot: true,
  }
  room.players.push(seat)
  return seat
}

export function findPartyRoom(code: string): PartyRoom | undefined {
  return partyRooms.get(code.trim().toUpperCase())
}

export function joinPartyRoom(room: PartyRoom, session: Session): PartySeat {
  const existing = room.players.find((player) => player.id === session.playerId)
  if (existing) {
    existing.connected = true
    existing.name = session.name
    return existing
  }
  if (room.state !== null) throw new GameError('That game has already started')
  if (room.players.length >= PARTY_MAX_PLAYERS) throw new GameError('That table is full (6 seats)')
  const seat: PartySeat = {
    id: session.playerId,
    name: session.name,
    color: freeColor(room),
    seat: room.players.length,
    icon: freeIcon(room),
    connected: true,
  }
  room.players.push(seat)
  return seat
}

function reseat(room: PartyRoom): void {
  room.players = room.players.map((player, index) => ({ ...player, seat: index }))
}

export function leavePartyRoom(room: PartyRoom, playerId: string): void {
  if (room.state !== null) {
    const player = room.players.find((entry) => entry.id === playerId)
    if (player) player.connected = false
    // Bots never leave, so the room closes when every human has gone.
    if (room.players.filter((entry) => !entry.bot).every((entry) => !entry.connected)) {
      clearPartyBots(room.code)
      partyRooms.delete(room.code)
      return
    }
    if (!room.state.finished) room.state = skipTurn(room.state)
    schedulePartyBots(room)
    return
  }
  room.players = room.players.filter((player) => player.id !== playerId)
  reseat(room)
  if (room.players.length === 0) {
    clearPartyBots(room.code)
    partyRooms.delete(room.code)
    return
  }
  if (room.hostId === playerId) room.hostId = room.players[0].id
}

/** A player swaps their icon; an icon already held by someone else is refused. */
export function setPartyIcon(room: PartyRoom, playerId: string, icon: PartyIcon): void {
  if (room.state !== null) throw new GameError('Icons are locked once the game starts')
  if (!PARTY_ICONS.includes(icon)) throw new GameError('That icon does not exist')
  const player = room.players.find((entry) => entry.id === playerId)
  if (!player) throw new GameError('You are not at this table')
  const taken = room.players.some((entry) => entry.id !== playerId && entry.icon === icon)
  if (taken) throw new GameError('That icon is already taken — pick another')
  player.icon = icon
  notify(room)
}

/** Host changes the board difficulty or turns team mode on, in the lobby only. */
export function setPartyOptions(room: PartyRoom, playerId: string, next: Partial<PartyOptions>): void {
  if (room.state !== null) throw new GameError('Settings are locked once the game starts')
  if (room.hostId !== playerId) throw new GameError('Only the host can change the settings')
  if (next.difficulty !== undefined) {
    if (!isPartyDifficulty(next.difficulty)) throw new GameError('Unknown difficulty')
    room.options.difficulty = next.difficulty as PartyDifficulty
  }
  if (next.teams !== undefined) room.options.teams = Boolean(next.teams)
  notify(room)
}

export function addPartyChat(room: PartyRoom, playerId: string, textInput: string): void {
  const player = room.players.find((entry) => entry.id === playerId)
  if (!player) throw new GameError('You are not at this table')
  const text = String(textInput ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 120)
  if (!text) throw new GameError('Type something first')
  room.chatSeq += 1
  room.chat.push({
    id: room.chatSeq,
    playerId,
    name: player.name,
    text,
    at: Date.now(),
  })
  room.chat = room.chat.slice(-50)
  notify(room)
}

export function partyInputs(room: PartyRoom): PartyPlayerInput[] {
  return room.players.map((player, index) => ({
    id: player.id,
    name: player.name,
    color: player.color,
    seat: player.seat,
    icon: player.icon,
    // Teams alternate around the table: seats 0,2,4 vs 1,3,5.
    team: index % 2,
  }))
}

export function startPartyRoom(room: PartyRoom, playerId: string): void {
  if (room.state !== null) throw new GameError('That game has already started')
  if (room.hostId !== playerId) throw new GameError('Only the host can start')
  if (room.players.length < PARTY_MIN_PLAYERS) throw new GameError('You need at least two players')
  if (room.options.teams && room.players.length % 2 !== 0) {
    throw new GameError('Team game needs an even number of players — add one more or switch to individual play')
  }
  const rng = mulberry32(room.seed)
  room.state = createPartyState(room.kind, partyInputs(room), rng, room.options)
  notify(room)
  schedulePartyBots(room)
}

export function partyAction(room: PartyRoom, playerId: string, action: PartyAction): void {
  if (!room.state) throw new GameError('The game has not started')
  const rng = mulberry32((room.seed ^ (room.state.turnNumber * 2654435761) ^ room.state.seq) >>> 0)
  room.state = applyPartyAction(room.state, playerId, action, rng)
  notify(room)
  schedulePartyBots(room)
}

/**
 * Play again: any seated player can deal another round, as often as they like.
 * Seats, colours, animals and the table palette all rotate before the deal.
 */
export function resetPartyRoom(room: PartyRoom, playerId: string): void {
  if (!room.players.some((player) => player.id === playerId)) {
    throw new GameError('You are not at this table')
  }
  if (room.state === null) return
  if (!room.state.finished) throw new GameError('Finish this game before starting another')
  clearPartyBots(room.code)
  room.state = null
  room.round += 1
  room.theme += 1
  room.seed = Math.floor(Math.random() * 0x7fffffff)
  rotateSeats(room)
  notify(room)
  // Deal straight away; if the table cannot start (odd seats for teams) it
  // stays in the lobby with the new colours already showing.
  try {
    startPartyRoom(room, room.hostId)
  } catch {
    /* lobby */
  }
}

export function partyDisconnect(room: PartyRoom, playerId: string): void {
  const player = room.players.find((entry) => entry.id === playerId)
  if (!player) return
  player.connected = false
  if (room.state === null) {
    room.players = room.players.filter((entry) => entry.id !== playerId)
    reseat(room)
    if (room.players.length === 0) {
      clearPartyBots(room.code)
      partyRooms.delete(room.code)
      return
    }
    if (room.hostId === playerId) room.hostId = room.players[0].id
  } else if (!room.state.finished) {
    const active = room.state.players[room.state.turn]
    if (active?.id === playerId) room.state = skipTurn(room.state)
    schedulePartyBots(room)
  }
  if (room.players.filter((entry) => !entry.bot).every((entry) => !entry.connected)) {
    clearPartyBots(room.code)
    partyRooms.delete(room.code)
    return
  }
  notify(room)
}

/* --------------------------------------------------------------- bot turns */

const botTimers = new Map<string, ReturnType<typeof setTimeout>>()

export function clearPartyBots(code: string): void {
  const timer = botTimers.get(code)
  if (!timer) return
  clearTimeout(timer)
  botTimers.delete(code)
}

function botOnTurn(room: PartyRoom): boolean {
  const state = room.state
  if (!state || state.finished) return false
  const active = state.players[state.turn]
  return Boolean(room.players.find((player) => player.id === active?.id)?.bot)
}

/** Plays one bot move and books the next one, so an AI table runs by itself. */
export function schedulePartyBots(room: PartyRoom): void {
  clearPartyBots(room.code)
  if (!botOnTurn(room)) return
  const timer = setTimeout(() => {
    botTimers.delete(room.code)
    const live = partyRooms.get(room.code)
    if (!live || !live.state || !botOnTurn(live)) return
    const active = live.state.players[live.state.turn]
    try {
      const rng = mulberry32((live.seed ^ (live.state.turnNumber * 2654435761) ^ live.state.seq) >>> 0)
      const action = partyBotAction(live.state, rng)
      if (!action) return
      live.state = applyPartyAction(live.state, active.id, action, rng)
    } catch {
      return
    }
    notify(live)
    schedulePartyBots(live)
  }, 900)
  timer.unref?.()
  botTimers.set(room.code, timer)
}

export { PARTY_MIN_PLAYERS, PARTY_MAX_PLAYERS }
