const KEY = 'twill.session.v1'

export interface SessionInfo {
  token: string
  playerId: string
  name: string
}

export function readSession(): SessionInfo | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SessionInfo
    if (!parsed?.token || !parsed.playerId) return null
    return parsed
  } catch {
    return null
  }
}

export function writeSession(session: SessionInfo): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    /* storage can be unavailable — the session then only lives in memory */
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export async function mintSession(name?: string): Promise<SessionInfo> {
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (!response.ok) throw new Error('Could not reach the TWILL server')
  const data = (await response.json()) as { token: string; session: { playerId: string; name: string } }
  return { token: data.token, playerId: data.session.playerId, name: data.session.name }
}

export async function ensureSession(): Promise<SessionInfo> {
  const existing = readSession()
  if (existing) return existing
  const fresh = await mintSession()
  writeSession(fresh)
  return fresh
}
