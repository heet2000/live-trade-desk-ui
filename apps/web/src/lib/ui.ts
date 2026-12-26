import { create } from 'zustand'

import type { TimeZone } from '@desk/ui-kit/format'

/** What the page is drawn in. */
export type Theme = 'dark' | 'light'
/** What the user picked: a fixed theme, or follow the computer's light/dark appearance. */
export type ThemePref = Theme | 'system'

interface UiState {
  tz: TimeZone
  themePref: ThemePref
  /** The theme in use now (the system's when themePref is 'system'). */
  theme: Theme
  setTz: (tz: TimeZone) => void
  setTheme: (pref: ThemePref) => void
}

function stored<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T | null) ?? fallback
  } catch {
    return fallback
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage may be unavailable (private mode); the setting still applies for this session
  }
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

function systemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark'
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

export function resolveTheme(pref: ThemePref): Theme {
  return pref === 'system' ? systemTheme() : pref
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

const initialPref = stored<ThemePref>('desk.theme', 'system')

/** Display preferences used everywhere (time zone, theme). Saved on the server in Settings too. */
export const useUi = create<UiState>()((set) => ({
  tz: stored<TimeZone>('desk.tz', 'America/New_York'),
  themePref: initialPref,
  theme: resolveTheme(initialPref),
  setTz: (tz) => {
    remember('desk.tz', tz)
    set({ tz })
  },
  setTheme: (pref) => {
    remember('desk.theme', pref)
    const theme = resolveTheme(pref)
    applyTheme(theme)
    set({ themePref: pref, theme })
  },
}))

/** Follow the computer's appearance while the preference is 'system' (macOS can switch at sunset). */
export function watchSystemTheme(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const mq = window.matchMedia(DARK_QUERY)
  const onChange = () => {
    const { themePref } = useUi.getState()
    if (themePref !== 'system') return
    const theme = systemTheme()
    applyTheme(theme)
    useUi.setState({ theme })
  }
  mq.addEventListener('change', onChange)
  return () => {
    mq.removeEventListener('change', onChange)
  }
}
