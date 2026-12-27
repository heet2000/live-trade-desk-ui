import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts'

import type { Bar, Timeframe } from './candles'
import { DrawLayer, type Scene } from './drawLayer'
import { indexOf, shapesOf, timeAt, touches, type Px, type View } from './drawShapes'
import {
  followOtherTabs,
  NEW_SESSION,
  POINTS,
  useDrawings,
  type Colour,
  type Drawing,
  type Mode,
  type Point,
  type Tool,
} from './drawings'
import { price } from './model'
import { useToast } from './toastStore'

/** Pulling the mouse further than this is a drag, not a click. */
const DRAG = 6
/** The magnet pulls a point to a price of the candle that is not further away. */
const PULL = 30
/** How many candles wide a new long or short position is. */
const WIDE = 20

interface Draft {
  tool: Mode
  points: Point[]
  colour: Colour
  /** Where the next point would be. */
  next: Point | null
  /** A finished measurement: it stays until the next click. */
  done: boolean
}

interface Drag {
  before: Drawing
  now: Drawing
  /** The point that moves; null: the whole drawing. */
  handle: number | null
  from: Px
}

export interface Shown {
  bars: Bar[]
  tf: Timeframe
  line: boolean
}

const isBrush = (d: { tool: Mode }) => d.tool === 'brush'
const isPosition = (d: { tool: Mode }) => d.tool === 'long' || d.tool === 'short'

/** One point of a drawing moved to `to`. */
export function movePoint(d: Drawing, handle: number, to: Point): Drawing {
  const points = d.points.map((p, i) => (i === handle ? to : p))
  const [entry, stop, target] = points
  if (!isPosition(d) || !entry || !stop || !target) return { ...d, points }
  // the stop stays on its side of the entry and the target on the other; both end at the same candle
  const up = d.tool === 'long' ? 1 : -1
  const end = handle === 0 ? stop.t : to.t
  const side = (p: number, sign: number, other: number) => (sign * (p - other) < 0 ? other : p)
  const low = handle === 0 ? { ...entry, p: side(side(entry.p, up, stop.p), -up, target.p) } : entry
  return {
    ...d,
    points: [low, { t: end, p: side(stop.p, -up, low.p) }, { t: end, p: side(target.p, up, low.p) }],
  }
}

export function remove(instrumentId: string, name: string, gone: Drawing[]) {
  const s = useDrawings.getState()
  const ids = new Set(gone.map((d) => d.id))
  s.put(
    instrumentId,
    (s.items[instrumentId] ?? []).filter((d) => !ids.has(d.id)),
  )
  useDrawings.setState({ selected: null })
  const what = gone.length === 1 ? 'Drawing' : `${gone.length} drawings`
  useToast.getState().tell({
    icon: 'trash',
    tone: 'mut',
    text: `${what} removed from ${name}.`,
    ms: 8000,
    action: {
      label: 'Undo',
      run: () => {
        const now = useDrawings.getState()
        const there = now.items[instrumentId] ?? []
        now.put(instrumentId, [...gone.filter((d) => !there.some((x) => x.id === d.id)), ...there])
      },
    },
  })
}

/** The mouse, finger and keys on one chart: draws, chooses, moves and removes its drawings. */
export class DrawControl {
  readonly layer: DrawLayer
  private draft: Draft | null = null
  private drag: Drag | null = null
  private down: Px | null = null
  /** The press belongs to a drawing: the chart must not scroll with it. */
  private mine = false
  /** The visible candles before the first zoom in. */
  private wide = 0
  private readonly stops: (() => void)[] = []
  private readonly el: HTMLElement
  private readonly chart: IChartApi
  private readonly series: ISeriesApi<'Candlestick'>
  private readonly id: string
  /** Can change while the chart is open: the live snapshot may name it differently. */
  name = ''
  decimals = 2
  private readonly shown: () => Shown | null

  constructor(
    el: HTMLElement,
    chart: IChartApi,
    series: ISeriesApi<'Candlestick'>,
    instrumentId: string,
    shown: () => Shown | null,
  ) {
    this.el = el
    this.chart = chart
    this.series = series
    this.id = instrumentId
    this.shown = shown
    this.layer = new DrawLayer(() => this.scene())
    useDrawings.setState(NEW_SESSION)
    series.attachPrimitive(this.layer)
    const on = (to: EventTarget, type: string, f: (e: never) => void) => {
      to.addEventListener(type, f as EventListener, { capture: true, passive: false })
      this.stops.push(() => {
        to.removeEventListener(type, f as EventListener, { capture: true })
      })
    }
    on(el, 'pointerdown', this.onDown)
    on(window, 'pointermove', this.onMove)
    on(window, 'pointerup', this.onUp)
    on(window, 'pointercancel', () => {
      this.cancel()
    })
    // the chart library scrolls on these two
    const keep = (e: Event) => {
      if (!this.mine) return
      e.stopPropagation()
      if (e.type === 'touchstart' && e.cancelable) e.preventDefault()
    }
    on(el, 'mousedown', keep)
    on(el, 'touchstart', keep)
    on(window, 'keydown', this.onKey)
    this.stops.push(followOtherTabs())
    this.stops.push(
      useDrawings.subscribe((s, before) => {
        if (s.mode !== before.mode) {
          this.draft = null
          el.dataset.draw = s.mode === 'cursor' ? '' : 'tool'
        }
        if (before.kept && !s.kept)
          useToast.getState().tell({
            icon: 'warn',
            tone: 'neg',
            text: 'This browser cannot save your drawings. They will be gone when you close the page.',
          })
        this.layer.refresh()
      }),
    )
  }

  stop() {
    this.stops.forEach((f) => {
      f()
    })
    useDrawings.setState(NEW_SESSION)
  }

  // ------------------------------------------------------------ what to paint

  private items(): Drawing[] {
    return useDrawings.getState().items[this.id] ?? []
  }

  private view(): View | null {
    const now = this.shown()
    const scale = this.chart.timeScale()
    const zero = scale.logicalToCoordinate(0 as Logical)
    const one = scale.logicalToCoordinate(1 as Logical)
    if (!now?.bars.length || zero === null || one === null || one === zero) return null
    return {
      width: scale.width(),
      height: this.chart.panes()[0]?.getHeight() ?? 0,
      bars: now.bars,
      tf: now.tf,
      decimals: this.decimals,
      x: (i) => zero + i * (one - zero),
      y: (p) => this.series.priceToCoordinate(p),
    }
  }

  private scene(): Scene {
    const out: Scene = { shapes: [], handles: [], levels: [] }
    const v = this.view()
    if (!v) return out
    const { hidden, selected, typing } = useDrawings.getState()
    if (!hidden)
      for (const kept of this.items()) {
        const d = this.drag?.before.id === kept.id ? this.drag.now : kept
        if (typing?.id === d.id) continue
        out.shapes.push(...shapesOf(d, v))
        const first = d.points[0]
        const y = d.tool === 'level' && first ? v.y(first.p) : null
        if (first && y !== null) out.levels.push({ y, text: price(first.p, this.decimals), colour: d.colour })
        if (d.id === selected) out.handles.push(...this.handles(d, v))
      }
    const { draft } = this
    if (draft) {
      const points = draft.next ? [...draft.points, draft.next] : draft.points
      out.shapes.push(...shapesOf({ ...draft, points }, v))
      if (!draft.done && !isBrush(draft)) out.handles.push(...this.handles({ ...draft, points }, v))
    }
    return out
  }

  private handles(d: { tool: Mode; points: Point[] }, v: View): Px[] {
    if (isBrush(d) || d.tool === 'text' || d.tool === 'emoji') return []
    return d.points.map((p) => ({
      x: d.tool === 'level' ? v.width / 2 : v.x(indexOf(v.bars, v.tf, p.t)),
      y: d.tool === 'vertical' ? v.height / 2 : (v.y(p.p) ?? NaN),
    }))
  }

  // ------------------------------------------------------------ where the mouse is

  private place(e: PointerEvent): Px {
    const r = this.el.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  private point(at: Px, v: View, exact = false): Point | null {
    const place = (at.x - v.x(0)) / (v.x(1) - v.x(0))
    const index = exact ? place : Math.round(place)
    let p = this.series.coordinateToPrice(at.y) as number | null
    if (p === null) return null
    const bar = v.bars[index]
    if (!exact && bar && useDrawings.getState().magnet) {
      const prices = this.shown()?.line ? [bar.c] : [bar.o, bar.h, bar.l, bar.c]
      const away = (x: number) => Math.abs((v.y(x) ?? Infinity) - at.y)
      const near = prices.reduce((a, b) => (away(b) < away(a) ? b : a))
      if (away(near) <= PULL) p = near
    }
    return { t: timeAt(v.bars, v.tf, index), p: this.round(p) }
  }

  private round(p: number) {
    return Number(p.toFixed(this.decimals))
  }

  /** The drawing at a place, the newest first; the points of the chosen one before everything else. */
  private find(at: Px, v: View, reach: number): { d: Drawing; handle: number | null } | null {
    const { hidden, locked, selected } = useDrawings.getState()
    if (hidden || locked) return null
    const items = this.items()
    const chosen = items.find((d) => d.id === selected)
    if (chosen) {
      const i = this.handles(chosen, v).findIndex((h) => Math.hypot(h.x - at.x, h.y - at.y) <= reach + 4)
      if (i >= 0) return { d: chosen, handle: i }
    }
    const d = items.findLast((x) => touches(shapesOf(x, v), at, reach))
    return d ? { d, handle: null } : null
  }

  // ------------------------------------------------------------ mouse and finger

  private readonly onDown = (e: PointerEvent) => {
    this.mine = false
    if (e.button !== 0 || !e.isPrimary) return
    const v = this.view()
    const at = this.place(e)
    if (!v || at.x < 0 || at.y < 0 || at.x > v.width || at.y > v.height) return
    const s = useDrawings.getState()
    if (s.typing) (document.activeElement as HTMLElement | null)?.blur() // keeps what was typed
    if (this.draft?.done) this.draft = null
    if (s.mode === 'cursor') {
      const hit = this.find(at, v, e.pointerType === 'touch' ? 14 : 6)
      useDrawings.setState({ selected: hit?.d.id ?? null })
      if (hit) {
        this.mine = true
        this.drag = { before: hit.d, now: hit.d, handle: hit.handle, from: at }
      }
      return
    }
    this.mine = true
    this.down = at
    const p = this.point(at, v, s.mode === 'brush')
    if (!p) return
    this.draft ??= { tool: s.mode, points: [], colour: s.colour, next: null, done: false }
    const last = this.draft.points.at(-1)
    if (last?.t === p.t && last.p === p.p) return // a double click: not two points in one place
    this.draft.points.push(p)
    this.draft.next = null
    if (this.draft.points.length === this.needs(s.mode) && this.draft.points.length > 1) this.finish(v)
    this.layer.refresh()
  }

  private needs(mode: Mode): number {
    return mode === 'measure' || mode === 'zoom' ? 2 : mode === 'cursor' ? 0 : POINTS[mode]
  }

  private readonly onMove = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const { drag, draft } = this
    const inside = e.target instanceof Node && this.el.contains(e.target)
    if (!drag && !draft && !inside) return
    const v = this.view()
    if (!v) return
    const at = this.place(e)
    if (drag) {
      drag.now = this.moved(drag, at, v)
    } else if (draft && !draft.done) {
      const p = this.point(at, v, isBrush(draft))
      if (!p) return
      if (!isBrush(draft)) draft.next = this.needs(draft.tool) > 1 ? p : null
      else if (this.down && Math.hypot(at.x - this.down.x, at.y - this.down.y) >= 3) {
        draft.points.push(p)
        this.down = at
      } else return
    } else {
      if (useDrawings.getState().mode === 'cursor') this.el.dataset.draw = this.find(at, v, 6) ? 'hit' : ''
      return
    }
    this.layer.refresh()
  }

  private moved({ before, handle, from }: Drag, at: Px, v: View): Drawing {
    if (Math.hypot(at.x - from.x, at.y - from.y) < 3) return before // a click with a trembling hand
    if (handle !== null) {
      const p = this.point(at, v)
      return p ? movePoint(before, handle, p) : before
    }
    const [p0, p1] = [this.series.coordinateToPrice(from.y), this.series.coordinateToPrice(at.y)]
    if (p0 === null || p1 === null) return before
    const exact = isBrush(before)
    const part = (at.x - from.x) / (v.x(1) - v.x(0))
    const by = exact ? part : Math.round(part)
    const points = before.points.map((p) => ({
      t: by ? timeAt(v.bars, v.tf, indexOf(v.bars, v.tf, p.t, exact) + by) : p.t,
      p: this.round(p.p + p1 - p0),
    }))
    return { ...before, points }
  }

  private readonly onUp = (e: PointerEvent) => {
    if (!e.isPrimary) return
    const { drag, draft, down } = this
    this.drag = null
    this.down = null
    if (drag) {
      if (drag.now !== drag.before) this.put(this.items().map((d) => (d.id === drag.now.id ? drag.now : d)))
      this.layer.refresh()
      return
    }
    const v = this.view()
    if (!draft || draft.done || !down || !v) return
    if (isBrush(draft)) {
      this.finish(v)
      return
    }
    const needs = this.needs(draft.tool)
    if (needs === 1) this.finish(v)
    else if (needs === 2 && draft.points.length === 1) {
      const at = this.place(e)
      const p = this.point(at, v)
      const first = draft.points[0]
      // pressed, pulled and let go: that is both points
      if (!p || Math.hypot(at.x - down.x, at.y - down.y) <= DRAG || (first?.t === p.t && first.p === p.p))
        return
      draft.points.push(p)
      this.finish(v)
    }
  }

  // ------------------------------------------------------------ a drawing is ready

  private put(items: Drawing[]) {
    useDrawings.getState().put(this.id, items)
  }

  private finish(v: View) {
    const { draft } = this
    if (!draft) return
    draft.next = null
    const s = useDrawings.getState()
    const [first, second] = draft.points
    if (draft.tool === 'measure') {
      s.pick('cursor')
      this.draft = { ...draft, done: true }
      this.layer.refresh()
      return
    }
    this.draft = null
    if (draft.tool === 'zoom') {
      s.pick('cursor')
      if (first && second) this.zoomIn(first, second, v)
      return
    }
    if (draft.tool === 'cursor' || !first) return
    if (draft.tool === 'text') {
      const [x, y] = [v.x(indexOf(v.bars, v.tf, first.t)), v.y(first.p) ?? 0]
      useDrawings.setState({ typing: { id: null, at: first, x, y, text: '' } })
      return
    }
    if (isBrush(draft) && draft.points.length < 2) return
    this.add(draft.tool, isPosition(draft) ? this.position(draft.tool, first, v) : draft.points)
  }

  private position(tool: Tool, entry: Point, v: View): Point[] {
    const at = v.y(entry.p) ?? 0
    const other = this.series.coordinateToPrice(at + v.height * 0.12) as number | null
    const least = 10 ** -this.decimals
    const risk = Math.max(Math.abs(entry.p - (other ?? entry.p)), least) * (tool === 'long' ? 1 : -1)
    const t = timeAt(v.bars, v.tf, indexOf(v.bars, v.tf, entry.t) + WIDE)
    return [entry, { t, p: this.round(entry.p - risk) }, { t, p: this.round(entry.p + 2 * risk) }]
  }

  private add(tool: Tool, points: Point[], text?: string) {
    const s = useDrawings.getState()
    const words = tool === 'emoji' ? s.emoji : text
    const d: Drawing = { id: crypto.randomUUID(), tool, points, colour: s.colour }
    this.put([...this.items(), words === undefined ? d : { ...d, text: words }])
    if (!s.stay) {
      s.pick('cursor')
      if (!s.locked) useDrawings.setState({ selected: d.id })
    }
  }

  /** The typed text is ready. An empty one is no drawing. */
  typed(text: string) {
    const s = useDrawings.getState()
    const { typing } = s
    if (!typing) return
    useDrawings.setState({ typing: null })
    const words = text.trim()
    if (typing.id !== null) {
      const id = typing.id
      if (words) this.put(this.items().map((d) => (d.id === id ? { ...d, text: words } : d)))
    } else if (words) this.add('text', [typing.at], words)
    else if (!s.stay) s.pick('cursor')
  }

  /** Change the words of a text that is there. */
  retype(d: Drawing) {
    const v = this.view()
    const at = d.points[0]
    if (!v || !at) return
    const [x, y] = [v.x(indexOf(v.bars, v.tf, at.t)), v.y(at.p) ?? 0]
    useDrawings.setState({ typing: { id: d.id, at, x, y, text: d.text ?? '' } })
  }

  // ------------------------------------------------------------ zoom

  private zoomIn(a: Point, b: Point, v: View) {
    const [i, j] = [indexOf(v.bars, v.tf, a.t), indexOf(v.bars, v.tf, b.t)]
    const range = this.chart.timeScale().getVisibleLogicalRange()
    if (Math.abs(i - j) < 2 || a.p === b.p || !range) return
    if (!useDrawings.getState().zoomed) this.wide = range.to - range.from
    this.chart.timeScale().setVisibleLogicalRange({ from: Math.min(i, j) - 0.5, to: Math.max(i, j) + 0.5 })
    this.series.priceScale().setVisibleRange({ from: Math.min(a.p, b.p), to: Math.max(a.p, b.p) })
    useDrawings.setState({ zoomed: true })
  }

  /** As wide as before the first zoom, around what is shown now; the prices fit by themselves again. */
  zoomOut() {
    if (!useDrawings.getState().zoomed) return
    const range = this.chart.timeScale().getVisibleLogicalRange()
    if (range) {
      const middle = (range.from + range.to) / 2
      this.chart
        .timeScale()
        .setVisibleLogicalRange({ from: middle - this.wide / 2, to: middle + this.wide / 2 })
    }
    this.series.priceScale().setAutoScale(true)
    useDrawings.setState({ zoomed: false })
  }

  // ------------------------------------------------------------ keys

  private cancel() {
    this.draft = null
    this.drag = null
    this.down = null
    this.layer.refresh()
  }

  private readonly onKey = (e: KeyboardEvent) => {
    if (
      e.target instanceof Element &&
      e.target.closest('input, textarea, select, [role=dialog], [role=menu]')
    )
      return
    const s = useDrawings.getState()
    if (e.key === 'Escape') {
      if (this.draft || this.drag) this.cancel()
      else if (s.mode !== 'cursor' || s.selected) s.pick('cursor')
      else return
      e.stopPropagation() // one Esc, one step back
      return
    }
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || s.locked) return
    const d = this.items().find((x) => x.id === s.selected)
    if (!d) return
    e.preventDefault()
    remove(this.id, this.name, [d])
  }

  /** The start of the oldest drawing that reaches into the candles from `first` on: without the candles
   * before it, a sloped line would only be about right. */
  oldest(first: number): number | null {
    const starts = this.items()
      .filter((d) => d.tool !== 'level')
      .map((d) => ({ d, times: d.points.map((p) => p.t) }))
      .filter(({ d, times }) => d.tool === 'ray' || d.tool === 'extended' || Math.max(...times) >= first)
      .map(({ times }) => Math.min(...times))
      .filter((t) => t < first)
    return starts.length ? Math.min(...starts) : null
  }
}
