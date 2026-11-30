import type { Ability } from '@twill/engine'
import { useEffect, useRef } from 'react'
import { GameTable } from '../components/GameTable'
import { vibrateTurn } from '../lib/haptics'
import { useRoom } from '../lib/socket'
import { Navigate, useNavigate, useParams } from 'react-router-dom'

export function GameRoom() {
  const { code } = useParams<{ code: string }>()
  const { room, error, setError, socket, session } = useRoom(code)
  const navigate = useNavigate()
  const buzzed = useRef<string>('')

  const meId = session?.playerId ?? room?.players[0]?.id ?? ''
  const myTurn = Boolean(room?.state && room.state.players[room.state.turn]?.id === meId && room.state.phase !== 'finished')

  useEffect(() => {
    if (!room?.state || !myTurn) return
    const key = `${room.state.turnNumber}:${room.state.phase}`
    if (buzzed.current === key) return
    buzzed.current = key
    vibrateTurn()
  }, [myTurn, room?.state])

  if (!code) return <Navigate to="/games" replace />

  if (!room) {
    return (
      <div className="panel mx-auto max-w-md p-8 text-center text-sm text-slate-300">
        {error ?? 'Opening the table…'}
      </div>
    )
  }

  if (!room.started || !room.state) return <Navigate to={`/room/${room.code}`} replace />

  const leave = () => {
    socket?.emit('room:leave')
    navigate('/games')
  }

  return (
    <GameTable
      state={room.state}
      meId={meId}
      canAct={myTurn}
      onRoll={() => socket?.emit('game:roll')}
      onMove={(pieceId: string, to: number) => socket?.emit('game:move', { pieceId, to })}
      onAbility={(ability: Ability, pieceId?: string) => socket?.emit('game:ability', { ability, pieceId })}
      onLeave={leave}
      onAgain={() => socket?.emit('room:again')}
      roomLabel={room.code}
      error={error}
      onDismissError={() => setError(null)}
    />
  )
}
