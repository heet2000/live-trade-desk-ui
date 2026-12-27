import { create } from 'zustand'

import type { LiveInstrument } from '@desk/live-stream'

/** The tab strip of Live Trades: which instruments have a tab, in what order, which are hidden. */
export interface TabsState {
  /** instrumentIds with a tab, left to right ("All live" is pinned before them and not listed). */
  tabs: string[]
  /** Hidden by the user: no tab, but the trades keep running and count in "All live". */
  hidden: string[]
  /** 'all' or an instrumentId. */
  active: string
}

export const ALL = 'all'
export const EMPTY_TABS: TabsState = { tabs: [], hidden: [], active: ALL }

/**
 * Bring the strip in line with a new snapshot.
 * - An instrument whose first trade just opened (no open trade in `before`) gets a tab at the right end,
 *   also when it was hidden; it is returned in `opened` so the page can tint it and say so.
 * - On the very first snapshot (`before` null) every instrument with open trades gets a tab, unless hidden.
 * - Tabs never disappear by themselves, even with no trade left; unknown ids are dropped. `charts`: the
 *   instruments that only have a chart; null: not known yet, so nothing is dropped.
 * - The active tab does not change.
 */
export function reconcile(
  s: TabsState,
  instruments: LiveInstrument[],
  before: Map<string, number> | null,
  charts: string[] | null = [],
): { state: TabsState; opened: string[] } {
  const ids = new Set([...instruments.map((i) => i.instrumentId), ...(charts ?? [])])
  const known = (k: string) => charts === null || ids.has(k)
  let tabs = s.tabs.filter(known)
  let hidden = s.hidden.filter(known)
  const opened: string[] = []
  for (const i of instruments) {
    const k = i.instrumentId
    if (!i.trades.length) continue
    const firstTrade = before !== null && !before.get(k)
    if (firstTrade) {
      hidden = hidden.filter((x) => x !== k)
      if (!tabs.includes(k)) {
        tabs = [...tabs, k]
        opened.push(k)
      }
    } else if (!tabs.includes(k) && !hidden.includes(k)) tabs = [...tabs, k]
  }
  const active = s.active === ALL || known(s.active) ? s.active : ALL
  const same =
    active === s.active &&
    tabs.length === s.tabs.length &&
    tabs.every((k, i) => k === s.tabs[i]) &&
    hidden.length === s.hidden.length &&
    hidden.every((k, i) => k === s.hidden[i])
  return { state: same ? s : { tabs, hidden, active }, opened }
}

/** Show an instrument: un-hide it, give it a tab if it has none, make it active. */
export function show(s: TabsState, id: string): TabsState {
  if (id === ALL) return { ...s, active: ALL }
  return {
    tabs: s.tabs.includes(id) ? s.tabs : [...s.tabs, id],
    hidden: s.hidden.filter((k) => k !== id),
    active: id,
  }
}

/** Hide tabs. If the active one goes, its right neighbour becomes active (else the left one, else All live). */
export function hide(s: TabsState, ids: string[]): TabsState {
  let { tabs, active } = s
  const hidden = s.hidden.slice()
  for (const id of ids) {
    const i = tabs.indexOf(id)
    if (i < 0) continue
    tabs = tabs.filter((k) => k !== id)
    if (!hidden.includes(id)) hidden.push(id)
    if (active === id) active = tabs[i] ?? tabs[i - 1] ?? ALL
  }
  return { tabs, hidden, active }
}

/** Move a tab one place left (-1) or right (+1). */
export function move(s: TabsState, id: string, by: -1 | 1): TabsState {
  const i = s.tabs.indexOf(id)
  const j = i + by
  if (i < 0 || j < 0 || j >= s.tabs.length) return s
  const tabs = s.tabs.slice()
  tabs.splice(i, 1)
  tabs.splice(j, 0, id)
  return { ...s, tabs }
}

/**
 * Which tabs fit in `room` px. Tabs shrink from 216 px to 150 px (the active one keeps 206); the rest go
 * into "N more". The active tab always stays visible: it swaps with the last visible one.
 */
export function fit(
  tabs: string[],
  active: string,
  room: number,
): { visible: string[]; overflow: string[]; width: number; activeWidth: number } {
  const n = tabs.length
  if (!n) return { visible: [], overflow: [], width: 216, activeWidth: 216 }
  let width = Math.min(216, room / n)
  let activeWidth = width
  if (width < 206 && n > 1) {
    activeWidth = 206
    width = (room - 206) / (n - 1)
  }
  if (width >= 150) return { visible: tabs, overflow: [], width, activeWidth }
  const count = Math.max(1, Math.floor((room - 150 - 206) / 150) + 1)
  let visible = tabs.slice(0, count)
  let overflow = tabs.slice(count)
  if (overflow.includes(active)) {
    const last = visible[visible.length - 1]
    visible = visible.slice(0, -1).concat(active)
    overflow = overflow.filter((k) => k !== active).concat(last === undefined ? [] : [last])
  }
  return { visible, overflow, width: 150, activeWidth: 206 }
}

// ------------------------------------------------------------------ store (saved in this browser)

const KEY = 'desk.live.tabs'

function load(): TabsState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY_TABS
    const v = JSON.parse(raw) as Partial<TabsState>
    return {
      tabs: Array.isArray(v.tabs) ? v.tabs.filter((x) => typeof x === 'string') : [],
      hidden: Array.isArray(v.hidden) ? v.hidden.filter((x) => typeof x === 'string') : [],
      active: typeof v.active === 'string' ? v.active : ALL,
    }
  } catch {
    return EMPTY_TABS
  }
}

interface TabsStore extends TabsState {
  set: (fn: (s: TabsState) => TabsState) => void
}

export const useTabs = create<TabsStore>()((setState, get) => ({
  ...load(),
  set: (fn) => {
    const { tabs, hidden, active } = get()
    const cur = { tabs, hidden, active }
    const next = fn(cur)
    if (next === cur) return
    setState(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // storage unavailable: the strip still works for this visit
    }
  },
}))
