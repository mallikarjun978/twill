import { COLORS, type Color } from '@twill/engine'

const KEY = 'twill.profile.v1'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export interface Profile {
  code: string
  name: string
  color: Color
  createdAt: number
}

export function makeCode(): string {
  let code = ''
  for (let index = 0; index < 6; index += 1) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
  }
  return code
}

/** Stable avatar colour for a code, so a friend looks the same every session. */
export function colorForCode(code: string): Color {
  let hash = 0
  for (const char of code.toUpperCase()) hash = (hash * 31 + char.charCodeAt(0)) % 100_003
  return COLORS[hash % COLORS.length]
}

export function readProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Profile>
    if (!parsed?.code) return null
    return {
      code: parsed.code,
      name: parsed.name?.trim() || 'You',
      color: parsed.color ?? colorForCode(parsed.code),
      createdAt: parsed.createdAt ?? Date.now(),
    }
  } catch {
    return null
  }
}

export function writeProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile))
  } catch {
    /* profile then only lives in memory for this session */
  }
}

export function ensureProfile(name = 'You'): Profile {
  const existing = readProfile()
  if (existing) return existing
  const code = makeCode()
  const profile: Profile = { code, name, color: colorForCode(code), createdAt: Date.now() }
  writeProfile(profile)
  return profile
}

export function updateProfile(patch: Partial<Omit<Profile, 'createdAt'>>): Profile {
  const current = ensureProfile()
  const next: Profile = {
    ...current,
    ...patch,
    code: (patch.code ?? current.code).toUpperCase(),
  }
  writeProfile(next)
  return next
}

/** Link a friend can open to add this account in one tap. */
export function inviteUrl(code: string, name?: string): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const params = new URLSearchParams({ add: code.toUpperCase() })
  if (name?.trim()) params.set('as', name.trim())
  return `${origin}/friends?${params.toString()}`
}
