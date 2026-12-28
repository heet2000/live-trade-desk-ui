import { create } from 'zustand'

import type { TimeZone } from '@desk/ui-kit/format'

/** What the page is drawn in. */
export type Theme = 'dark' | 'light'
/** What the user picked: a fixed theme, or follow the computer's light/dark appearance. */
export type ThemePreference = Theme | 'system'

interface DisplaySettings {
  timeZone: TimeZone
  themePreference: ThemePreference
  /** The theme in use now (the system's when themePref is 'system'). */
  theme: Theme
  setTimeZone: (timeZone: TimeZone) => void
  setTheme: (preference: ThemePreference) => void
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

export function resolveTheme(preference: ThemePreference): Theme {
  return preference === 'system' ? systemTheme() : preference
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

const initialPreference = stored<ThemePreference>('desk.theme', 'system')

/** Display preferences used everywhere (time zone, theme). Saved on the server in Settings too. */
export const useDisplaySettings = create<DisplaySettings>()((set) => ({
  timeZone: stored<TimeZone>('desk.tz', 'America/New_York'),
  themePreference: initialPreference,
  theme: resolveTheme(initialPreference),
  setTimeZone: (timeZone) => {
    remember('desk.tz', timeZone)
    set({ timeZone })
  },
  setTheme: (preference) => {
    remember('desk.theme', preference)
    const theme = resolveTheme(preference)
    applyTheme(theme)
    set({ themePreference: preference, theme })
  },
}))

/** Follow the computer's appearance while the preference is 'system' (macOS can switch at sunset). */
export function watchSystemTheme(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined
  const mediaQuery = window.matchMedia(DARK_QUERY)
  const onChange = () => {
    const { themePreference } = useDisplaySettings.getState()
    if (themePreference !== 'system') return
    const theme = systemTheme()
    applyTheme(theme)
    useDisplaySettings.setState({ theme })
  }
  mediaQuery.addEventListener('change', onChange)
  return () => {
    mediaQuery.removeEventListener('change', onChange)
  }
}
