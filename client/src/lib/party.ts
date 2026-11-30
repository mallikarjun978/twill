import { useEffect, useState } from 'react'
import type { Color, PartyIcon, PartyKind, PartyOptions, PartyState } from '@twill/engine'
import { useSocket } from './socket'

export interface PartySeatView {
  id: string
  name: string
  color: Color
  seat: number
  icon: PartyIcon
  connected: boolean
  bot?: boolean
}

export interface PartyChatView {
  id: number
  playerId: string
  name: string
  text: string
  at: number
}

export interface PartySnapshotView {
  code: string
  kind: PartyKind
  hostId: string
  players: PartySeatView[]
  started: boolean
  state: PartyState | null
  options: PartyOptions
  chat: PartyChatView[]
  round: number
  theme: number
}

export function partyInviteUrl(code: string): string {
  return `${window.location.origin}/party/${code}`
}

/** Joins a party room by code and keeps its server snapshot in sync. */
export function usePartyRoom(code: string | undefined) {
  const { socket, session } = useSocket()
  const [party, setParty] = useState<PartySnapshotView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [joined, setJoined] = useState(false)

  useEffect(() => {
    if (!socket || !code) return
    const target = code.trim().toUpperCase()
    const onUpdate = (snapshot: PartySnapshotView | null) => {
      setJoined(true)
      setParty(snapshot)
    }
    const onError = (payload: { message?: string }) => setError(payload?.message ?? 'Something went wrong')
    socket.on('party:update', onUpdate)
    socket.on('game:error', onError)
    socket.emit('party:join', { code: target })
    return () => {
      socket.off('party:update', onUpdate)
      socket.off('game:error', onError)
    }
  }, [socket, code])

  return { party, error, setError, socket, session, joined }
}
