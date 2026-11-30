import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { io, type Socket } from 'socket.io-client'
import type { RoomSnapshotView } from './roomTypes'
import {
  clearSession,
  ensureSession,
  mintSession,
  readSession,
  writeSession,
  type SessionInfo,
} from './session'

interface SocketContextValue {
  socket: Socket | null
  session: SessionInfo | null
  error: string | null
  setName: (name: string) => Promise<void>
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  session: null,
  error: null,
  setName: async () => undefined,
})

export function SocketProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(() => readSession())
  const [socket, setSocket] = useState<Socket | null>(null)
  const [error, setError] = useState<string | null>(null)
  const socketRef = useRef<Socket | null>(null)

  const connect = useCallback((info: SessionInfo) => {
    socketRef.current?.removeAllListeners()
    socketRef.current?.close()

    const sock = io({ auth: { token: info.token }, transports: ['websocket', 'polling'] })

    sock.on('session:invalid', () => {
      sock.close()
      clearSession()
      let stored: string | undefined
      try {
        stored = localStorage.getItem('twill.name') ?? undefined
      } catch {
        stored = undefined
      }
      mintSession(stored)
        .then((fresh) => {
          writeSession(fresh)
          setSession(fresh)
          connect(fresh)
        })
        .catch(() => setError('Lost the connection to the TWILL server.'))
    })

    sock.on('connect_error', () => setError('Cannot reach the TWILL server. Is it running on port 3001?'))
    sock.on('connect', () => setError(null))

    socketRef.current = sock
    setSocket(sock)
  }, [])

  useEffect(() => {
    let cancelled = false
    ensureSession()
      .then((info) => {
        if (cancelled) return
        setSession(info)
        connect(info)
      })
      .catch(() => {
        if (!cancelled) setError('The TWILL server is not reachable. Start it with npm run dev.')
      })
    return () => {
      cancelled = true
      socketRef.current?.removeAllListeners()
      socketRef.current?.close()
      socketRef.current = null
    }
  }, [connect])

  const setName = useCallback(
    async (name: string) => {
      const trimmed = name.trim().slice(0, 20)
      if (!trimmed) return
      try {
        localStorage.setItem('twill.name', trimmed)
      } catch {
        /* ignore */
      }
      const fresh = await mintSession(trimmed)
      writeSession(fresh)
      setSession(fresh)
      connect(fresh)
    },
    [connect],
  )

  return (
    <SocketContext.Provider value={{ socket, session, error, setName }}>{children}</SocketContext.Provider>
  )
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext)
}

export function useRoom(code: string | undefined) {
  const { socket, session } = useSocket()
  const [room, setRoom] = useState<RoomSnapshotView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [joined, setJoined] = useState(false)

  useEffect(() => {
    if (!socket || !code) return
    const onUpdate = (snapshot: RoomSnapshotView | null) => {
      setRoom(snapshot)
      setJoined(true)
    }
    const onError = (payload: { message?: string }) => setError(payload?.message ?? 'Something went wrong')

    socket.on('room:update', onUpdate)
    socket.on('game:error', onError)
    socket.emit('room:join', { code })

    return () => {
      socket.off('room:update', onUpdate)
      socket.off('game:error', onError)
    }
  }, [socket, code])

  return { room, error, setError, socket, session, joined }
}
