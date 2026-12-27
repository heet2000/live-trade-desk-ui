import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router'

import { Ico, Loading, type IconName } from '@desk/ui-kit'
import { DeskStream, LIVE_CHANNEL } from '@desk/live-stream'
import { useMe, useSettings } from '../shared/queries'
import { api } from '@desk/api-client'
import { useUi, type ThemePreference } from '../lib/ui'
import { DeskStreamContext, useChannels } from '../shared/stream'
import { KillSwitchButton } from '../features/live/KillSwitch'
import { useOpenTradeCount } from '../features/live/live'
import { syncDrawings } from '../features/live/drawingSync'
import { Menu } from '../features/live/Menu'
import { menuAt, type MenuAt } from '../features/live/menuPlace'
import { ToastView } from '../features/live/toast'
import '../features/live/live.css'
import './layout.css'

/** The left rail of the design (the bottom bar on a phone). */
const LINKS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/', label: 'Live paper trade', icon: 'radio', end: true },
  { to: '/strategies', label: 'Strategies', icon: 'layers' },
  { to: '/pnl', label: 'P&L', icon: 'calendar' },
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
  const queryClient = useQueryClient()
  const { setTimeZone, setTheme } = useUi()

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
  const [theme, setThemeMenu] = useState<MenuAt | null>(null)
  const preference = useUi((state) => state.themePreference)
  return (
    <nav aria-label="Pages" className="rail">
      <div className="rail-logo" aria-hidden="true">
        LT
      </div>
      {LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className="rail-nav">
          <Ico name={link.icon} size={20} />
          {link.label}
          {link.to === '/' && open > 0 && (
            <span className="rail-badge numeric" aria-label={`${String(open)} open trades`}>
              {open}
            </span>
          )}
        </NavLink>
      ))}
      <button
        type="button"
        className="rail-nav rail-theme"
        aria-label={`Theme, now ${preference}`}
        aria-haspopup="menu"
        onClick={(event) => {
          const element = event.currentTarget
          setThemeMenu((menu) => (menu ? null : menuAt(element, 260, 140, 72)))
        }}
      >
        <Ico name={THEME_ICON[preference]} size={20} />
        Theme
      </button>
      {theme && (
        <ThemeMenu
          position={theme}
          onClose={() => {
            setThemeMenu(null)
          }}
        />
      )}
      <span className="rail-paper">Paper</span>
      <KillSwitchButton className="rail-nav rail-kill" />
    </nav>
  )
}

const THEME_ICON: Record<ThemePreference, IconName> = { system: 'screen', light: 'sun', dark: 'moon' }
const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Same as this device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Theme: same as this device, light or dark. Applies at once, kept in this browser and in Settings. */
function ThemeMenu({ position, onClose }: { position: MenuAt; onClose: () => void }) {
  const { themePreference, setTheme } = useUi()
  const settings = useSettings()
  const queryClient = useQueryClient()
  const pick = (value: ThemePreference) => {
    setTheme(value)
    onClose()
    const current = settings.data
    if (!current) return
    const body = { ...current, display: { ...current.display, theme: value } }
    void api<typeof current>('/api/settings', { method: 'PUT', json: body }).then((out) => {
      queryClient.setQueryData(['settings'], out)
    })
  }
  return (
    <Menu position={position} label="Theme" onClose={onClose}>
      {THEMES.map((option) => (
        <button
          key={option.value}
          type="button"
          role="menuitemradio"
          aria-checked={themePreference === option.value}
          onClick={() => {
            pick(option.value)
          }}
        >
          <Ico name={THEME_ICON[option.value]} />
          {option.label}
          {themePreference === option.value && (
            <span style={{ marginLeft: 'auto' }}>
              <Ico name="check" />
            </span>
          )}
        </button>
      ))}
    </Menu>
  )
}
