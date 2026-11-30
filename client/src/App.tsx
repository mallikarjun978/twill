import { Shell } from './components/Shell'
import { hasOnboarded } from './lib/onboarding'
import { Account } from './screens/Account'
import { Friends } from './screens/Friends'
import { Games } from './screens/Games'
import { GameRoom } from './screens/GameRoom'
import { Home } from './screens/Home'
import { HowToPlay } from './screens/HowToPlay'
import { Lobby } from './screens/Lobby'
import { LocalGame } from './screens/LocalGame'
import { PartyRoom } from './screens/PartyRoom'
import { Settings } from './screens/Settings'
import { Welcome } from './screens/Welcome'
import { useEffect } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'

/** First visit lands on the step-by-step tour; invite links are never interrupted. */
function FirstRun() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (location.pathname !== '/' || hasOnboarded()) return
    navigate('/welcome', { replace: true })
  }, [location.pathname, navigate])

  return null
}

function Layout() {
  return (
    <Shell>
      <FirstRun />
      <Outlet />
    </Shell>
  )
}

function NotFound() {
  return (
    <div className="panel mx-auto max-w-md p-8 text-center">
      <h1 className="font-display text-3xl font-black">Lost the thread</h1>
      <p className="mt-2 text-sm text-slate-400">That page does not exist.</p>
      <Link to="/" className="btn-primary mt-5">
        Back home
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="welcome" element={<Welcome />} />
        <Route path="play" element={<Navigate to="/games" replace />} />
        <Route path="games" element={<Games />} />
        <Route path="party/:code" element={<PartyRoom />} />
        <Route path="room/:code" element={<Lobby />} />
        <Route path="game/:code" element={<GameRoom />} />
        <Route path="local" element={<LocalGame />} />
        <Route path="account" element={<Account />} />
        <Route path="friends" element={<Friends />} />
        <Route path="settings" element={<Settings />} />
        <Route path="how-to-play" element={<HowToPlay />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
