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
  state: TabsState,
  instruments: LiveInstrument[],
  before: Map<string, number> | null,
  charts: string[] | null = [],
): { state: TabsState; opened: string[] } {
  const ids = new Set([...instruments.map((instrument) => instrument.instrumentId), ...(charts ?? [])])
  const known = (instrumentId: string) => charts === null || ids.has(instrumentId)
  let tabs = state.tabs.filter(known)
  let hidden = state.hidden.filter(known)
  const opened: string[] = []
  for (const instrument of instruments) {
    const instrumentId = instrument.instrumentId
    if (!instrument.trades.length) continue
    const firstTrade = before !== null && !before.get(instrumentId)
    if (firstTrade) {
      hidden = hidden.filter((hiddenId) => hiddenId !== instrumentId)
      if (!tabs.includes(instrumentId)) {
        tabs = [...tabs, instrumentId]
        opened.push(instrumentId)
      }
    } else if (!tabs.includes(instrumentId) && !hidden.includes(instrumentId)) tabs = [...tabs, instrumentId]
  }
  const active = state.active === ALL || known(state.active) ? state.active : ALL
  const same =
    active === state.active &&
    tabs.length === state.tabs.length &&
    tabs.every((instrumentId, index) => instrumentId === state.tabs[index]) &&
    hidden.length === state.hidden.length &&
    hidden.every((instrumentId, index) => instrumentId === state.hidden[index])
  return { state: same ? state : { tabs, hidden, active }, opened }
}

/** Show an instrument: un-hide it, give it a tab if it has none, make it active. */
export function show(state: TabsState, id: string): TabsState {
  if (id === ALL) return { ...state, active: ALL }
  return {
    tabs: state.tabs.includes(id) ? state.tabs : [...state.tabs, id],
    hidden: state.hidden.filter((instrumentId) => instrumentId !== id),
    active: id,
  }
}

/** Hide tabs. If the active one goes, its right neighbour becomes active (else the left one, else All live). */
export function hide(state: TabsState, ids: string[]): TabsState {
  let { tabs, active } = state
  const hidden = state.hidden.slice()
  for (const id of ids) {
    const index = tabs.indexOf(id)
    if (index < 0) continue
    tabs = tabs.filter((instrumentId) => instrumentId !== id)
    if (!hidden.includes(id)) hidden.push(id)
    if (active === id) active = tabs[index] ?? tabs[index - 1] ?? ALL
  }
  return { tabs, hidden, active }
}

/** Move a tab one place left (-1) or right (+1). */
export function move(state: TabsState, id: string, step: -1 | 1): TabsState {
  const index = state.tabs.indexOf(id)
  const target = index + step
  if (index < 0 || target < 0 || target >= state.tabs.length) return state
  const tabs = state.tabs.slice()
  tabs.splice(index, 1)
  tabs.splice(target, 0, id)
  return { ...state, tabs }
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
  const tabCount = tabs.length
  if (!tabCount) return { visible: [], overflow: [], width: 216, activeWidth: 216 }
  let width = Math.min(216, room / tabCount)
  let activeWidth = width
  if (width < 206 && tabCount > 1) {
    activeWidth = 206
    width = (room - 206) / (tabCount - 1)
  }
  if (width >= 150) return { visible: tabs, overflow: [], width, activeWidth }
  const count = Math.max(1, Math.floor((room - 150 - 206) / 150) + 1)
  let visible = tabs.slice(0, count)
  let overflow = tabs.slice(count)
  if (overflow.includes(active)) {
    const last = visible[visible.length - 1]
    visible = visible.slice(0, -1).concat(active)
    overflow = overflow
      .filter((instrumentId) => instrumentId !== active)
      .concat(last === undefined ? [] : [last])
  }
  return { visible, overflow, width: 150, activeWidth: 206 }
}

// ------------------------------------------------------------------ store (saved in this browser)

const KEY = 'desk.live.tabs'

function load(): TabsState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY_TABS
    const saved = JSON.parse(raw) as Partial<TabsState>
    return {
      tabs: Array.isArray(saved.tabs) ? saved.tabs.filter((tabId) => typeof tabId === 'string') : [],
      hidden: Array.isArray(saved.hidden) ? saved.hidden.filter((tabId) => typeof tabId === 'string') : [],
      active: typeof saved.active === 'string' ? saved.active : ALL,
    }
  } catch {
    return EMPTY_TABS
  }
}

interface TabsStore extends TabsState {
  set: (change: (state: TabsState) => TabsState) => void
}

export const useTabs = create<TabsStore>()((setState, get) => ({
  ...load(),
  set: (change) => {
    const { tabs, hidden, active } = get()
    const current = { tabs, hidden, active }
    const next = change(current)
    if (next === current) return
    setState(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // storage unavailable: the strip still works for this visit
    }
  },
}))
