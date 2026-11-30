import { useCallback, useEffect, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { colorForCode, ensureProfile } from './profile'
import type { Color } from '@twill/engine'

export interface FriendView {
  code: string
  name: string
  color: string
  online: boolean
  activity: string | null
  lastSeen: number
  since: number
}

export interface FriendRequestView {
  code: string
  name: string
  color: string
  at: number
}

export interface FriendListView {
  me: { code: string; name: string; color: string }
  friends: FriendView[]
  incoming: FriendRequestView[]
  outgoing: FriendRequestView[]
}

/** Fired when the local name or avatar changes, so the server learns about it. */
export const PROFILE_CHANGED = 'twill:profile-changed'

export function announceProfile(): void {
  window.dispatchEvent(new Event(PROFILE_CHANGED))
}

export function friendColor(code: string): Color {
  return colorForCode(code)
}

export function lastSeenLabel(at: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

/** One line for a friend row: what they are doing, or when they were last here. */
export function presenceLabel(friend: FriendView): string {
  if (friend.online) return friend.activity ?? 'Online'
  return `Offline · seen ${lastSeenLabel(friend.lastSeen)}`
}

export interface FriendsApi {
  view: FriendListView | null
  error: string | null
  request: (code: string) => void
  accept: (code: string) => void
  decline: (code: string) => void
  remove: (code: string) => void
  cancel: (code: string) => void
  /** Pulls a friend into the room this device is sitting in. */
  invite: (code: string, room: string, kind: 'party' | 'twill') => void
}

export interface FriendInvite {
  fromCode: string
  fromName: string
  roomCode: string
  kind: 'party' | 'twill'
  game: string
}

/** Live invites from friends to the private room they are hosting. */
export function useFriendInvites(socket: Socket | null): {
  invite: FriendInvite | null
  clear: () => void
} {
  const [invite, setInvite] = useState<FriendInvite | null>(null)

  useEffect(() => {
    if (!socket) return
    const onInvite = (payload: FriendInvite | null) => {
      if (payload?.roomCode) setInvite(payload)
    }
    socket.on('friend:invite', onInvite)
    return () => {
      socket.off('friend:invite', onInvite)
    }
  }, [socket])

  return { invite, clear: () => setInvite(null) }
}

/**
 * The friend graph lives on the server: requests, the mutual list and each
 * friend's online/game status all arrive as `friend:update` snapshots.
 */
export function useFriends(socket: Socket | null): FriendsApi {
  const [view, setView] = useState<FriendListView | null>(null)
  const [error, setError] = useState<string | null>(null)

  const hello = useCallback(() => {
    if (!socket) return
    const profile = ensureProfile()
    socket.emit('friend:hello', { code: profile.code, name: profile.name, color: profile.color })
  }, [socket])

  useEffect(() => {
    if (!socket) return
    const onUpdate = (next: FriendListView | null) => {
      if (next) setView(next)
    }
    const onError = (payload: { message?: string }) => setError(payload?.message ?? 'Could not update your friends')

    socket.on('friend:update', onUpdate)
    socket.on('game:error', onError)
    socket.on('connect', hello)
    window.addEventListener(PROFILE_CHANGED, hello)
    if (socket.connected) hello()

    return () => {
      socket.off('friend:update', onUpdate)
      socket.off('game:error', onError)
      socket.off('connect', hello)
      window.removeEventListener(PROFILE_CHANGED, hello)
    }
  }, [socket, hello])

  const send = useCallback(
    (event: string, code: string) => {
      if (!socket) {
        setError('Not connected to the server yet.')
        return
      }
      setError(null)
      socket.emit(event, { code: code.trim().toUpperCase() })
    },
    [socket],
  )

  return {
    view,
    error,
    request: (code) => send('friend:request', code),
    accept: (code) => send('friend:accept', code),
    decline: (code) => send('friend:decline', code),
    remove: (code) => send('friend:remove', code),
    cancel: (code) => send('friend:cancel', code),
    invite: (code, room, kind) => {
      if (!socket) {
        setError('Not connected to the server yet.')
        return
      }
      setError(null)
      socket.emit('friend:invite', { code: code.trim().toUpperCase(), room: room.trim().toUpperCase(), kind })
    },
  }
}
