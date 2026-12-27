import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router'

import { Ico, Loading, type IconName } from '@desk/ui-kit'
import { DeskStream, LIVE_CHANNEL, LiveStream, useLive } from '@desk/live-stream'
import { useMe, useSettings } from '../shared/queries'
import { api } from '@desk/api-client'
import { useUi, type ThemePref } from '../lib/ui'
import { LiveBand } from '../shared/LiveBand'
import { DeskStreamContext, useChannels } from '../shared/stream'
import { KillSwitchButton } from '../features/live/KillSwitch'
import { useOpenTradeCount } from '../features/live/live'
import { Menu } from '../features/live/Menu'
import { menuAt, type MenuAt } from '../features/live/menuPlace'
import { ToastView } from '../features/live/toast'
import '../features/live/live.css'
import './layout.css'

/** The left rail of the design. Markets, Risk and Settings are left out of the phone's bottom bar. */
const LINKS: { to: string; label: string; icon: IconName; end?: boolean; phone?: false }[] = [
  { to: '/', label: 'Live paper trade', icon: 'radio', end: true },
  { to: '/strategies', label: 'Strategies', icon: 'layers' },
  { to: '/backtests', label: 'Backtests', icon: 'flask' },
  { to: '/journal', label: 'Journal', icon: 'book' },
  { to: '/markets', label: 'Markets', icon: 'candle', phone: false },
  { to: '/risk', label: 'Risk', icon: 'shield', phone: false },
  { to: '/settings', label: 'Settings', icon: 'gear', phone: false },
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
  const me = useMe()
  const settings = useSettings()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { setTz, setTheme } = useUi()

  useEffect(() => {
    const onUnauthorized = () => {
      qc.clear()
      void navigate('/login')
    }
    window.addEventListener('desk:unauthorized', onUnauthorized)
    return () => {
      window.removeEventListener('desk:unauthorized', onUnauthorized)
    }
  }, [navigate, qc])

  // Display preferences saved on the server win over the browser's last values.
  useEffect(() => {
    if (!settings.data) return
    setTz(settings.data.display.timezone)
    setTheme(settings.data.display.theme)
  }, [settings.data, setTz, setTheme])

  // One stream per signed-in tab: live dashboard data and backtest progress.
  const [desk] = useState(() => new DeskStream())
  useEffect(() => {
    if (!me.data) return
    desk.connect()
    return () => {
      desk.close()
    }
  }, [me.data, desk])

  const rate = settings.data?.streaming.update_rate
  const msgpack = settings.data?.streaming.msgpack
  useEffect(() => {
    if (!me.data || rate === undefined || msgpack === undefined) return
    const stream = new LiveStream(rate, msgpack ? 'msgpack' : 'json')
    stream.connect()
    return () => {
      stream.close()
      useLive.getState().reset()
    }
  }, [me.data, rate, msgpack])

  // Browser notifications for fills, exits and blocked orders (Settings → Alerts), while this tab is open.
  const browserAlerts = settings.data?.alerts.browser ?? false
  useEffect(() => {
    if (!browserAlerts || !('Notification' in window) || Notification.permission !== 'granted') return
    let seen = new Set((useLive.getState().snap?.signals ?? []).map((s) => String(s.id)))
    return useLive.subscribe((state) => {
      const rows = state.snap?.signals ?? []
      for (const s of rows) {
        const id = String(s.id)
        if (seen.has(id)) continue
        if (s.status === 'filled' || s.status.startsWith('closed') || s.status === 'blocked') {
          new Notification(`XAU/USD Desk · paper · ${s.status}`, { body: `${s.tag} · ${s.reason}`, tag: id })
        }
      }
      seen = new Set(rows.map((s) => String(s.id)))
    })
  }, [browserAlerts])

  if (me.isPending) {
    return (
      <div className="main">
        <Loading height={200} />
      </div>
    )
  }
  if (me.isError) return <Navigate to="/login" replace />

  return (
    <DeskStreamContext.Provider value={desk}>
      <div className="app">
        <Rail />
        <main className="main">
          <LiveBand />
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
  const pref = useUi((s) => s.themePref)
  return (
    <nav aria-label="Pages" className="rail">
      <div className="rail-logo" aria-hidden="true">
        XD
      </div>
      {LINKS.map((l) => (
        <NavLink
          key={l.to}
          to={l.to}
          end={l.end}
          className={`rail-nav${l.phone === false ? ' rail-wide' : ''}`}
        >
          <Ico name={l.icon} size={20} />
          {l.label}
          {l.to === '/' && open > 0 && (
            <span className="rail-badge num" aria-label={`${String(open)} open trades`}>
              {open}
            </span>
          )}
        </NavLink>
      ))}
      <button
        type="button"
        className="rail-nav rail-theme"
        aria-label={`Theme, now ${pref}`}
        aria-haspopup="menu"
        onClick={(e) => {
          const el = e.currentTarget
          setThemeMenu((m) => (m ? null : menuAt(el, 260, 140, 72)))
        }}
      >
        <Ico name={THEME_ICON[pref]} size={20} />
        Theme
      </button>
      {theme && (
        <ThemeMenu
          at={theme}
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

const THEME_ICON: Record<ThemePref, IconName> = { system: 'screen', light: 'sun', dark: 'moon' }
const THEMES: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'Same as this device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Theme: same as this device, light or dark. Applies at once, kept in this browser and in Settings. */
function ThemeMenu({ at, onClose }: { at: MenuAt; onClose: () => void }) {
  const { themePref, setTheme } = useUi()
  const settings = useSettings()
  const qc = useQueryClient()
  const pick = (value: ThemePref) => {
    setTheme(value)
    onClose()
    const cur = settings.data
    if (!cur) return
    const body = {
      market_data: cur.market_data,
      streaming: cur.streaming,
      display: { ...cur.display, theme: value },
      alerts: cur.alerts,
      ai: cur.ai,
      api_key: null,
      ai_api_key: null,
    }
    void api<typeof cur>('/api/settings', { method: 'PUT', json: body }).then((out) => {
      qc.setQueryData(['settings'], out)
    })
  }
  return (
    <Menu at={at} label="Theme" onClose={onClose}>
      {THEMES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="menuitemradio"
          aria-checked={themePref === t.value}
          onClick={() => {
            pick(t.value)
          }}
        >
          <Ico name={THEME_ICON[t.value]} />
          {t.label}
          {themePref === t.value && (
            <span style={{ marginLeft: 'auto' }}>
              <Ico name="check" />
            </span>
          )}
        </button>
      ))}
    </Menu>
  )
}
