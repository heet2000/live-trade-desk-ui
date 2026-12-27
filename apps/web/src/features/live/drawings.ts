import { create } from 'zustand'

/** The tools that leave a drawing on the chart, and how many points each one needs. */
export const POINTS = {
  trend: 2,
  arrow: 2,
  ray: 2,
  extended: 2,
  level: 1,
  vertical: 1,
  box: 2,
  fib: 2,
  pattern: 5,
  long: 1, // one click; the stop and the target are made with it and can be dragged
  short: 1,
  brush: 0, // as long as the button is down
  text: 1,
  emoji: 1,
  range: 2,
} as const

export type Tool = keyof typeof POINTS
export type LineTool = 'trend' | 'arrow' | 'ray' | 'extended' | 'level' | 'vertical' | 'box'
/** What the mouse does on the chart. Measure and zoom leave nothing behind. */
export type Mode = Tool | 'cursor' | 'measure' | 'zoom'

export const COLOURS = ['info', 'pos', 'neg', 'act', 'text'] as const
/** Names of theme colours, so that a drawing is readable in light and dark. */
export type Colour = (typeof COLOURS)[number]

export interface Point {
  /** Epoch seconds, as the candles' own times. */
  t: number
  p: number
}

export interface Drawing {
  id: string
  tool: Tool
  points: Point[]
  colour: Colour
  /** Of a text or an emoji. */
  text?: string
}

const PREFIX = 'desk.live.drawings.'
const OPTIONS = 'desk.live.drawTools'

const isPoint = (x: unknown): x is Point => {
  const v = x as Partial<Point> | null
  return Number.isFinite(v?.t) && Number.isFinite(v?.p)
}

function isDrawing(x: unknown): x is Drawing {
  const d = x as Partial<Drawing> | null
  if (!d || typeof d.id !== 'string' || !Array.isArray(d.points) || !d.points.every(isPoint)) return false
  if (typeof d.tool !== 'string' || !Object.hasOwn(POINTS, d.tool)) return false
  if (!COLOURS.some((c) => c === d.colour)) return false
  if ((d.tool === 'text' || d.tool === 'emoji') && typeof d.text !== 'string') return false
  const n = d.points.length
  return d.tool === 'brush' ? n > 1 : n === (d.tool === 'long' || d.tool === 'short' ? 3 : POINTS[d.tool])
}

function parse(raw: string | null): Drawing[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter(isDrawing) : []
  } catch {
    return []
  }
}

/** The drawings of every instrument, as this browser keeps them. */
export function savedDrawings(): Record<string, Drawing[]> {
  const out: Record<string, Drawing[]> = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(PREFIX)) out[key.slice(PREFIX.length)] = parse(localStorage.getItem(key))
    }
  } catch {
    // storage unavailable: nothing was kept
  }
  return out
}

interface Options {
  /** Points jump to the open, high, low or close of the candle. */
  magnet: boolean
  /** The tool stays chosen after a drawing. */
  stay: boolean
  /** Nothing can be moved or removed. */
  locked: boolean
  /** The last choice of each group. */
  line: LineTool
  position: 'long' | 'short'
  emoji: string
  colour: Colour
}

const DEFAULTS: Options = {
  magnet: false,
  stay: false,
  locked: false,
  line: 'trend',
  position: 'long',
  emoji: '🎯',
  colour: 'info',
}

export const LINES: LineTool[] = ['trend', 'arrow', 'ray', 'extended', 'level', 'vertical', 'box']
export const EMOJI = [
  '🎯',
  '🚀',
  '🔥',
  '👍',
  '👎',
  '⚠️',
  '✅',
  '❌',
  '⭐',
  '💰',
  '📈',
  '📉',
  '🐂',
  '🐻',
  '🙂',
  '🤔',
]

export function savedOptions(): Options {
  let v: Partial<Options> = {}
  try {
    v = (JSON.parse(localStorage.getItem(OPTIONS) ?? '{}') ?? {}) as Partial<Options>
  } catch {
    // broken or unavailable: the defaults
  }
  return {
    magnet: v.magnet === true,
    stay: v.stay === true,
    locked: v.locked === true,
    line: LINES.find((x) => x === v.line) ?? DEFAULTS.line,
    position: v.position === 'short' ? 'short' : 'long',
    emoji: EMOJI.find((x) => x === v.emoji) ?? DEFAULTS.emoji,
    colour: COLOURS.find((x) => x === v.colour) ?? DEFAULTS.colour,
  }
}

/** A text being typed on the chart. `id`: the drawing it changes, null for a new one. */
export interface Typing {
  id: string | null
  at: Point
  x: number
  y: number
  text: string
}

interface Session {
  mode: Mode
  selected: string | null
  typing: Typing | null
  /** Hides every drawing. Not kept for the next visit: nobody should miss a level they marked. */
  hidden: boolean
  zoomed: boolean
}

export const NEW_SESSION: Session = {
  mode: 'cursor',
  selected: null,
  typing: null,
  hidden: false,
  zoomed: false,
}

interface DrawStore extends Options, Session {
  items: Record<string, Drawing[]>
  /** False: this browser could not keep them (storage full or off). They stay until the page closes. */
  kept: boolean
  put: (instrumentId: string, items: Drawing[]) => void
  option: (o: Partial<Options>) => void
  pick: (mode: Mode) => void
}

/** Drawings per instrument (kept in this browser), the tools' options, and what is going on now. */
export const useDrawings = create<DrawStore>()((set, get) => ({
  ...savedOptions(),
  ...NEW_SESSION,
  items: savedDrawings(),
  kept: true,
  put: (instrumentId, items) => {
    let kept = true
    try {
      if (items.length) localStorage.setItem(PREFIX + instrumentId, JSON.stringify(items))
      else localStorage.removeItem(PREFIX + instrumentId)
    } catch {
      kept = false
    }
    set((s) => ({ kept, items: { ...s.items, [instrumentId]: items } }))
  },
  option: (o) => {
    set(o)
    const { magnet, stay, locked, line, position, emoji, colour } = get()
    try {
      localStorage.setItem(OPTIONS, JSON.stringify({ magnet, stay, locked, line, position, emoji, colour }))
    } catch {
      // storage unavailable: the choice still holds for this visit
    }
  },
  pick: (mode) => {
    // drawing while everything is hidden would look as if nothing happened
    set((s) => ({ mode, selected: null, typing: null, hidden: mode === 'cursor' ? s.hidden : false }))
  },
}))

/** Another tab or window of this browser drew something: show it here too. */
export function followOtherTabs(): () => void {
  const onStorage = (e: StorageEvent) => {
    if (!e.key?.startsWith(PREFIX)) return
    const id = e.key.slice(PREFIX.length)
    useDrawings.setState((s) => ({ items: { ...s.items, [id]: parse(e.newValue) } }))
  }
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener('storage', onStorage)
  }
}
