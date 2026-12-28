import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router'

import { Icon, Loading, type IconName } from '@desk/ui-kit'
import { DeskStream, LIVE_CHANNEL } from '@desk/live-stream'
import { useMe, useSettings } from '../shared/queries'
import { useDisplaySettings } from '../lib/displaySettings'
import { DeskStreamContext, useChannels } from '../shared/stream'
import { ConnectionNotice } from '../features/live/ConnectionNotice'
import { KillSwitchButton } from '../features/live/KillSwitch'
import { useOpenTradeCount } from '../features/live/liveQueries'
import { syncDrawings } from '../features/live/drawingSync'
import { ToastView } from '../features/live/ToastView'
import '../features/live/live.css'
import './layout.css'

/** The left rail of the design (the bottom bar on a phone). */
const LINKS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Live paper trade', icon: 'radio', end: true },
  { to: '/strategies', label: 'Strategies', icon: 'layers' },
  { to: '/pnl', label: 'P&L', icon: 'calendar' },
  { to: '/desk', label: 'Desk health', icon: 'pulse' },
  { to: '/settings', label: 'Settings', icon: 'gear' },
]

/** Shown only while the first page of a visit loads (a lazy page opened by its address). */
export function AppLoading() {
  return (
    <main className="app-loading">
      <Loading height={400} />
    </main>
  )
}

export function AppLayout() {
  const account = useMe()
  const settings = useSettings()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const queryClient = useQueryClient()
  const { setTimeZone, setTheme } = useDisplaySettings()

  useEffect(() => {
    const onUnauthorized = () => {
      queryClient.clear()
      void navigate('/login')
    }
    window.addEventListener('desk:unauthorized', onUnauthorized)
    return () => {
      window.removeEventListener('desk:unauthorized', onUnauthorized)
    }
  }, [navigate, queryClient])

  // Display preferences saved on the server win over the browser's last values.
  useEffect(() => {
    if (!settings.data) return
    setTimeZone(settings.data.display.timezone)
    setTheme(settings.data.display.theme)
  }, [settings.data, setTimeZone, setTheme])

  // One WebSocket per signed-in tab.
  const [desk] = useState(() => new DeskStream())
  useEffect(() => {
    if (!account.data) return
    desk.connect()
    return () => {
      desk.close()
    }
  }, [account.data, desk])

  const user = account.data?.id
  useEffect(() => (user === undefined ? undefined : syncDrawings(user)), [user])

  if (account.isPending) {
    return (
      <div className="main">
        <Loading height={200} />
      </div>
    )
  }
  if (account.isError) return <Navigate to="/login" replace />

  return (
    <DeskStreamContext.Provider value={desk}>
      <div className="app">
        <Rail />
        <main className="main">
          {pathname !== '/' && <ConnectionNotice />}
          <Outlet />
        </main>
        <ToastView />
      </div>
    </DeskStreamContext.Provider>
  )
}

function Rail() {
  useChannels([LIVE_CHANNEL])
  const open = useOpenTradeCount()
  return (
    <nav aria-label="Pages" className="rail">
      <div className="rail-logo" aria-hidden="true">
        LT
      </div>
      {LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className="rail-nav">
          <Icon name={link.icon} size={20} />
          {link.label}
          {link.to === '/' && open > 0 && (
            <span className="rail-badge number" aria-label={`${String(open)} open trades`}>
              {open}
            </span>
          )}
        </NavLink>
      ))}
      <span className="rail-paper">Paper</span>
      <KillSwitchButton className="rail-nav rail-kill" />
    </nav>
  )
}
