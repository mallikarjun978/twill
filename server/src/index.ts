import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import cors from '@fastify/cors'
import fastifyStatic from '@fastify/static'
import {
  MAX_PLAYERS,
  applyMove,
  currentPlayer,
  isPartyKind,
  mulberry32,
  rollDice,
  useAbility,
  type Ability,
  type Difficulty,
  type PartyAction,
  type PartyDifficulty,
  type PartyIcon,
} from '@twill/engine'
import Fastify from 'fastify'
import { Server, type Socket } from 'socket.io'
import {
  addBotToRoom,
  applyGameAction,
  canStart,
  createRoom,
  destroyRoom,
  findRoom,
  joinRoom,
  removeBotFromRoom,
  removePlayer,
  restartRoom,
  rooms,
  scheduleBot,
  setReady,
  setRoomNotifier,
  snapshot,
  startRoom,
} from './rooms'
import {
  addPartyChat,
  createPartyRoom,
  findPartyRoom,
  joinPartyRoom,
  PARTY_MAX_PLAYERS,
  leavePartyRoom,
  partyAction,
  partyDisconnect,
  partyRooms,
  partySnapshot,
  resetPartyRoom,
  setPartyIcon,
  setPartyNotifier,
  setPartyOptions,
  startPartyRoom,
  type PartyRoom,
} from './party'
import { createSession, getSession, type Session } from './session'
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  friendSnapshotFor,
  friendSockets,
  friendStats,
  isFriend,
  normalizeFriendCode,
  registerFriendSocket,
  removeFriend,
  sendFriendRequest,
  setFriendNotifier,
  setMemberActivity,
  unregisterFriendSocket,
} from './friends'
import type { Room } from './types'

const parsedPort = Number(process.env.PORT)
const PORT = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3001
const HOST = process.env.HOST || '127.0.0.1'
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN ?? '*'

const app = Fastify({ logger: false })

await app.register(cors, { origin: ALLOWED_ORIGIN === '*' ? true : ALLOWED_ORIGIN.split(',') })

app.get('/api/health', async () => ({
  ok: true,
  rooms: rooms.size,
  parties: partyRooms.size,
  friends: friendStats(),
  uptime: process.uptime(),
}))

app.post('/api/session', async (request) => {
  const body = (request.body ?? {}) as { name?: unknown }
  const name = typeof body.name === 'string' ? body.name : undefined
  return createSession(name)
})

const io = new Server(app.server, {
  cors: { origin: ALLOWED_ORIGIN === '*' ? true : ALLOWED_ORIGIN.split(',') },
})

setRoomNotifier((room) => {
  io.to(room.code).emit('room:update', snapshot(room))
  refreshPresence(room.code, 'code')
})

setPartyNotifier((room) => {
  io.to(partyChannel(room.code)).emit('party:update', partySnapshot(room))
  refreshPresence(room.code, 'partyCode')
})

function friendChannel(code: string): string {
  return `friends-${code}`
}

setFriendNotifier((code) => {
  io.to(friendChannel(code)).emit('friend:update', friendSnapshotFor(code))
})

function partyChannel(code: string): string {
  return `party-${code}`
}

interface SocketData {
  session?: Session
  code?: string
  partyCode?: string
  /** The player's stable friend code, sent by the client after connecting. */
  playerCode?: string
  bucket: { count: number; resetAt: number }
}

type AnyEvent = (...args: any[]) => void
type GameSocket = Socket<Record<string, AnyEvent>, Record<string, AnyEvent>, Record<string, AnyEvent>, SocketData>

const quickQueue: Array<{ socket: GameSocket; session: Session }> = []
/** Every open socket, so a room change can refresh its seats' friend presence. */
const liveSockets = new Map<string, GameSocket>()

function fail(socket: Socket, message: string): void {
  socket.emit('game:error', { message })
}

function guard(socket: Socket): boolean {
  const data = socket.data as SocketData
  const now = Date.now()
  if (now > data.bucket.resetAt) {
    data.bucket = { count: 0, resetAt: now + 1500 }
  }
  data.bucket.count += 1
  if (data.bucket.count > 12) {
    fail(socket, 'Slow down a moment.')
    return false
  }
  return true
}

function attach(socket: GameSocket, room: Room): void {
  if (socket.data.code) socket.leave(socket.data.code)
  socket.data.code = room.code
  socket.join(room.code)
  socket.emit('room:update', snapshot(room))
  syncFriendPresence(socket)
}

function roomOf(socket: GameSocket): Room | undefined {
  const code = (socket.data as SocketData).code
  return code ? rooms.get(code) : undefined
}

function attachParty(socket: GameSocket, room: PartyRoom): void {
  if (socket.data.partyCode) socket.leave(partyChannel(socket.data.partyCode))
  socket.data.partyCode = room.code
  socket.join(partyChannel(room.code))
  socket.emit('party:update', partySnapshot(room))
  syncFriendPresence(socket)
}

const PARTY_LABELS: Record<string, string> = {
  snakes: 'Snakes & Ladders',
  letters: 'Find the Letter',
  memory: 'Memory Match',
}

/** What friends see: the game this socket is sitting in, if any. */
function activityFor(socket: GameSocket): string | null {
  const party = partyOf(socket)
  if (party) {
    const label = PARTY_LABELS[party.kind] ?? 'a party game'
    return party.state && !party.state.finished ? `Playing ${label}` : `In a ${label} room`
  }
  const room = roomOf(socket)
  if (!room) return null
  if (!room.state) return 'In a TWILL room'
  return room.state.phase === 'finished' ? 'Just finished TWILL' : 'Playing TWILL'
}

function syncFriendPresence(socket: GameSocket): void {
  const code = (socket.data as SocketData).playerCode
  if (!code) return
  setMemberActivity(code, activityFor(socket))
}

/**
 * Re-reads every seat's activity after a room changes, so a table that starts,
 * finishes or empties updates the status their friends see.
 */
function refreshPresence(roomCode: string, field: 'code' | 'partyCode'): void {
  for (const socket of liveSockets.values()) {
    if (socket.data[field] === roomCode) syncFriendPresence(socket)
  }
}

function friendCodeOf(socket: GameSocket): string | null {
  const code = (socket.data as SocketData).playerCode
  if (code) return code
  fail(socket, 'Reload the page — your friend code has not reached the server yet.')
  return null
}

function partyOf(socket: GameSocket): PartyRoom | undefined {
  const code = (socket.data as SocketData).partyCode
  return code ? partyRooms.get(code) : undefined
}

function tryPairQueue(): void {
  while (quickQueue.length >= 2) {
    const first = quickQueue.shift()
    const second = quickQueue.shift()
    if (!first || !second) return
    const room = createRoom('quick', first.session)
    joinRoom(room, second.session)
    room.players.forEach((p) => (p.ready = true))
    attach(first.socket, room)
    attach(second.socket, room)
    if (canStart(room)) startRoom(room)
  }
}

io.on('connection', (rawSocket) => {
  const socket = rawSocket as GameSocket
  const data = socket.data as SocketData
  const token = String(socket.handshake.auth?.token ?? '')
  const session = getSession(token)
  data.bucket = { count: 0, resetAt: 0 }
  if (!session) {
    socket.emit('session:invalid')
    return
  }
  data.session = session
  liveSockets.set(socket.id, socket)
  socket.emit('session:ready', { playerId: session.playerId, name: session.name })

  socket.on('room:create', (payload: { mode?: string; bots?: number; difficulty?: Difficulty } = {}) => {
    if (!guard(socket)) return
    try {
      const mode = payload.mode === 'quick' ? 'quick' : payload.mode === 'solo' ? 'solo' : 'private'
      const bots = mode === 'solo' ? Math.min(MAX_PLAYERS - 1, Math.max(1, Number(payload.bots ?? 1))) : 0
      const room = createRoom(mode, session, { bots, difficulty: payload.difficulty ?? 'normal' })
      attach(socket, room)
      if (mode === 'solo') startRoom(room)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not create the room')
    }
  })

  socket.on('room:join', (payload: { code?: string } = {}) => {
    if (!guard(socket)) return
    try {
      const code = String(payload.code ?? '').trim().toUpperCase()
      const room = code ? findRoom(code) : undefined
      if (!room) throw new Error('No room with that code')
      joinRoom(room, session)
      attach(socket, room)
      io.to(room.code).emit('room:update', snapshot(room))
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not join the room')
    }
  })

  socket.on('room:leave', () => {
    const room = roomOf(socket)
    if (!room) return
    removePlayer(room, session.playerId)
    socket.leave(room.code)
    data.code = undefined
    socket.emit('room:update', null)
    if (rooms.has(room.code)) io.to(room.code).emit('room:update', snapshot(room))
    syncFriendPresence(socket)
  })

  socket.on('room:ready', (payload: { ready?: boolean } = {}) => {
    const room = roomOf(socket)
    if (!room) return
    try {
      setReady(room, session.playerId, Boolean(payload.ready))
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not update readiness')
    }
  })

  socket.on('room:start', () => {
    const room = roomOf(socket)
    if (!room) return
    try {
      if (room.hostId !== session.playerId) throw new Error('Only the host can start')
      startRoom(room)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not start')
    }
  })

  socket.on('room:again', () => {
    const room = roomOf(socket)
    if (!room) return
    try {
      restartRoom(room, session.playerId)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not start another match')
    }
  })

  socket.on('room:addBot', (payload: { difficulty?: Difficulty } = {}) => {
    const room = roomOf(socket)
    if (!room) return
    try {
      if (room.hostId !== session.playerId) throw new Error('Only the host can add bots')
      addBotToRoom(room, payload.difficulty ?? 'normal')
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not add the bot')
    }
  })

  socket.on('room:removeBot', (payload: { botId?: string } = {}) => {
    const room = roomOf(socket)
    if (!room) return
    try {
      if (room.hostId !== session.playerId) throw new Error('Only the host can remove bots')
      if (payload.botId) removeBotFromRoom(room, payload.botId)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not remove the bot')
    }
  })

  socket.on(
    'party:create',
    (payload: { kind?: string; difficulty?: PartyDifficulty; teams?: boolean; bots?: number } = {}) => {
      if (!guard(socket)) return
      try {
        const kind = isPartyKind(payload.kind) ? payload.kind : 'snakes'
        const bots = Math.max(0, Math.min(5, Math.floor(Number(payload.bots ?? 0))))
        const room = createPartyRoom(kind, session, { difficulty: payload.difficulty, teams: payload.teams, bots })
        attachParty(socket, room)
        // A table opened for AI play starts at once; private rooms wait for the host.
        if (bots > 0) startPartyRoom(room, session.playerId)
      } catch (error) {
        fail(socket, error instanceof Error ? error.message : 'Could not open that table')
      }
    },
  )

  socket.on('party:join', (payload: { code?: string } = {}) => {
    if (!guard(socket)) return
    try {
      const code = String(payload.code ?? '').trim().toUpperCase()
      const room = code ? findPartyRoom(code) : undefined
      if (!room) throw new Error('No game with that code')
      joinPartyRoom(room, session)
      attachParty(socket, room)
      io.to(partyChannel(room.code)).emit('party:update', partySnapshot(room))
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not join that game')
    }
  })

  socket.on('party:leave', () => {
    const room = partyOf(socket)
    if (!room) return
    leavePartyRoom(room, session.playerId)
    socket.leave(partyChannel(room.code))
    data.partyCode = undefined
    socket.emit('party:update', null)
    if (partyRooms.has(room.code)) io.to(partyChannel(room.code)).emit('party:update', partySnapshot(room))
    syncFriendPresence(socket)
  })

  socket.on('party:settings', (payload: { difficulty?: PartyDifficulty; teams?: boolean } = {}) => {
    const room = partyOf(socket)
    if (!room) return
    try {
      setPartyOptions(room, session.playerId, payload)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not change the settings')
    }
  })

  socket.on('party:icon', (payload: { icon?: PartyIcon } = {}) => {
    const room = partyOf(socket)
    if (!room) return
    try {
      setPartyIcon(room, session.playerId, payload.icon as PartyIcon)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not pick that icon')
    }
  })

  socket.on('party:chat', (payload: { text?: string } = {}) => {
    if (!guard(socket)) return
    const room = partyOf(socket)
    if (!room) return
    try {
      addPartyChat(room, session.playerId, String(payload.text ?? ''))
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not send that message')
    }
  })

  socket.on('party:start', () => {
    const room = partyOf(socket)
    if (!room) return
    try {
      startPartyRoom(room, session.playerId)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not start that game')
    }
  })

  socket.on('party:action', (payload: { action?: PartyAction } = {}) => {
    if (!guard(socket)) return
    const room = partyOf(socket)
    if (!room) return
    try {
      const action = payload.action
      if (!action || typeof action.type !== 'string') throw new Error('Invalid game move')
      partyAction(room, session.playerId, action)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not make that move')
    }
  })

  socket.on('party:again', () => {
    const room = partyOf(socket)
    if (!room) return
    try {
      resetPartyRoom(room, session.playerId)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not restart that game')
    }
  })

  /* ------------------------------------------------------------- friends */

  socket.on('friend:hello', (payload: { code?: unknown; name?: unknown; color?: unknown } = {}) => {
    try {
      const code = normalizeFriendCode(payload.code)
      if (data.playerCode) {
        socket.leave(friendChannel(data.playerCode))
        unregisterFriendSocket(data.playerCode, socket.id)
      }
      data.playerCode = code
      socket.join(friendChannel(code))
      const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 20) : undefined
      const color = typeof payload.color === 'string' ? payload.color.trim().slice(0, 20) : undefined
      registerFriendSocket(code, socket.id, name, color)
      syncFriendPresence(socket)
      socket.emit('friend:update', friendSnapshotFor(code))
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not load your friends')
    }
  })

  socket.on('friend:request', (payload: { code?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      sendFriendRequest(code, payload.code)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not send that request')
    }
  })

  socket.on('friend:accept', (payload: { code?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      acceptFriendRequest(code, payload.code)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not accept that request')
    }
  })

  socket.on('friend:decline', (payload: { code?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      declineFriendRequest(code, payload.code)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not decline that request')
    }
  })

  socket.on('friend:remove', (payload: { code?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      removeFriend(code, payload.code)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not remove that friend')
    }
  })

  socket.on('friend:cancel', (payload: { code?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      cancelFriendRequest(code, payload.code)
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not cancel that request')
    }
  })

  /**
   * A friend at the table asks a friend to join it. The invite goes to every
   * socket that friend has open, wherever they are in TWILL.
   */
  socket.on('friend:invite', (payload: { code?: unknown; room?: unknown; kind?: unknown } = {}) => {
    if (!guard(socket)) return
    const code = friendCodeOf(socket)
    if (!code) return
    try {
      const target = normalizeFriendCode(payload.code)
      if (!isFriend(code, target)) throw new Error('Only friends can be invited to your table')
      const roomCode = String(payload.room ?? '').trim().toUpperCase()
      const kind = payload.kind === 'twill' ? 'twill' : 'party'
      let game = 'TWILL'
      if (kind === 'party') {
        const room = findPartyRoom(roomCode)
        if (!room) throw new Error('That table has closed')
        if (room.state !== null) throw new Error('That game has already started')
        if (room.players.length >= PARTY_MAX_PLAYERS) throw new Error('That table is full')
        game = PARTY_LABELS[room.kind] ?? 'a game'
      } else {
        const room = findRoom(roomCode)
        if (!room) throw new Error('That table has closed')
        if (room.state !== null) throw new Error('That match has already started')
        if (room.players.length >= MAX_PLAYERS) throw new Error('That table is full')
      }
      const sockets = friendSockets(target)
      for (const socketId of sockets) {
        io.to(socketId).emit('friend:invite', {
          fromCode: code,
          fromName: session.name,
          roomCode,
          kind,
          game,
        })
      }
      socket.emit('friend:invite:sent', { code: target, delivered: sockets.length > 0 })
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not send that invite')
    }
  })

  socket.on('match:join', () => {
    if (!guard(socket)) return
    if (quickQueue.some((entry) => entry.socket.id === socket.id)) return
    quickQueue.push({ socket, session })
    socket.emit('match:queued')
    tryPairQueue()
  })

  socket.on('match:leave', () => {
    const index = quickQueue.findIndex((entry) => entry.socket.id === socket.id)
    if (index >= 0) quickQueue.splice(index, 1)
    socket.emit('match:left')
  })

  socket.on('game:roll', () => {
    if (!guard(socket)) return
    const room = roomOf(socket)
    if (!room) return
    try {
      applyGameAction(room, session.playerId, () => {
        if (!room.state) return
        const rng = mulberry32((room.seed ^ (room.state.seq * 7919) ^ room.state.turnNumber) >>> 0)
        room.state = rollDice(room.state, rng)
      })
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not roll')
    }
  })

  socket.on('game:move', (payload: { pieceId?: string; to?: number } = {}) => {
    if (!guard(socket)) return
    const room = roomOf(socket)
    if (!room) return
    try {
      applyGameAction(room, session.playerId, () => {
        if (!room.state) return
        if (typeof payload.pieceId !== 'string' || typeof payload.to !== 'number') {
          throw new Error('Invalid move payload')
        }
        room.state = applyMove(room.state, { pieceId: payload.pieceId, to: payload.to })
      })
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not move')
    }
  })

  socket.on('game:ability', (payload: { ability?: Ability; pieceId?: string } = {}) => {
    if (!guard(socket)) return
    const room = roomOf(socket)
    if (!room) return
    try {
      applyGameAction(room, session.playerId, () => {
        if (!room.state) return
        if (payload.ability !== 'dash' && payload.ability !== 'shield' && payload.ability !== 'shift') {
          throw new Error('Unknown ability')
        }
        room.state = useAbility(room.state, payload.ability, payload.pieceId)
      })
    } catch (error) {
      fail(socket, error instanceof Error ? error.message : 'Could not use that ability')
    }
  })

  socket.on('game:summary', () => {
    const room = roomOf(socket)
    if (!room?.state) return
    socket.emit('game:summary', {
      winner: room.state.winner,
      players: room.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        threads: p.threads,
        stats: room.state!.stats[p.id],
      })),
      turns: room.state.turnNumber,
      logs: room.state.log.length,
    })
  })

  socket.on('disconnect', () => {
    liveSockets.delete(socket.id)
    const queued = quickQueue.findIndex((entry) => entry.socket.id === socket.id)
    if (queued >= 0) quickQueue.splice(queued, 1)
    if (data.playerCode) unregisterFriendSocket(data.playerCode, socket.id)
    const party = partyOf(socket)
    if (party) partyDisconnect(party, session.playerId)
    const room = roomOf(socket)
    if (room) {
      const player = room.players.find((p) => p.id === session.playerId)
      if (player) player.connected = false
      io.to(room.code).emit('room:update', snapshot(room))
      if (room.state === null) {
        removePlayer(room, session.playerId)
        if (rooms.has(room.code)) io.to(room.code).emit('room:update', snapshot(room))
      }
    }
  })
})

// Serve the built client (production mode) when it exists.
const here = path.dirname(fileURLToPath(import.meta.url))
const clientDist = path.resolve(here, '../../client/dist')
if (existsSync(clientDist)) {
  await app.register(fastifyStatic, { root: clientDist })
  app.setNotFoundHandler((request, reply) => {
    const url = request.raw.url ?? ''
    if (url.startsWith('/api') || url.startsWith('/socket.io')) {
      return reply.code(404).send({ error: 'Not found' })
    }
    return reply.sendFile('index.html')
  })
}

await app.listen({ port: PORT, host: HOST })
console.log(`TWILL server listening on http://${HOST}:${PORT}`)

process.on('SIGINT', () => {
  for (const room of rooms.values()) {
    if (room.botTimer) clearTimeout(room.botTimer)
    destroyRoom(room.code)
  }
  process.exit(0)
})

export { currentPlayer }
