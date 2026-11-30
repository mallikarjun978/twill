import { randomBytes } from 'node:crypto'
import { mulberry32 } from '@twill/engine'
import type { Session } from './types'

export type { Session }

/**
 * Guest sessions and in-memory room storage.
 *
 * The game is intentionally playable without any database: everything lives in
 * process memory for the lifetime of the server. `prisma/schema.prisma` is the
 * documented starting point for persistent accounts and match history.
 */
const sessions = new Map<string, Session>()

export function createSession(name?: string): { token: string; session: Session } {
  const token = randomBytes(24).toString('base64url')
  const session: Session = {
    playerId: `p_${randomBytes(6).toString('hex')}`,
    name: (name ?? '').trim().slice(0, 20) || `Guest-${randomBytes(2).toString('hex')}`,
  }
  sessions.set(token, session)
  return { token, session }
}

export function getSession(token: string | undefined): Session | undefined {
  if (!token) return undefined
  return sessions.get(token)
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

export function makeRoomCode(isTaken: (code: string) => boolean): string {
  const rng = mulberry32(Date.now() >>> 0)
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = ''
    for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)]
    if (!isTaken(code)) return code
  }
  return `X${Date.now().toString(36).toUpperCase().slice(-5)}`
}
