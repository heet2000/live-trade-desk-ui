import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts'

import type { Bar, Timeframe } from './candles'
import { DrawLayer, type Scene } from './drawLayer'
import { indexOf, shapesOf, timeAt, touches, type Pixel, type View } from './drawShapes'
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
import type { PriceRange } from './priceZoom'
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
  from: Pixel
}

/** A view of the chart. The places count from a candle, because older ones can load in front meanwhile. */
interface Before {
  first: number
  from: number
  to: number
  /** null: the prices fitted by themselves. */
  prices: PriceRange | null
}

export interface Shown {
  bars: Bar[]
  timeframe: Timeframe
  line: boolean
}

const isBrush = (drawing: { tool: Mode }) => drawing.tool === 'brush'
const isPosition = (drawing: { tool: Mode }) => drawing.tool === 'long' || drawing.tool === 'short'

/** One point of a drawing moved to `to`. */
export function movePoint(drawing: Drawing, handle: number, destination: Point): Drawing {
  const points = drawing.points.map((point, index) => (index === handle ? destination : point))
  const [entry, stop, target] = points
  if (!isPosition(drawing) || !entry || !stop || !target) return { ...drawing, points }
  // the stop stays on its side of the entry and the target on the other; both end at the same candle
  const direction = drawing.tool === 'long' ? 1 : -1
  const end = handle === 0 ? stop.time : destination.time
  const side = (price: number, sign: number, other: number) => (sign * (price - other) < 0 ? other : price)
  const low =
    handle === 0
      ? { ...entry, price: side(side(entry.price, direction, stop.price), -direction, target.price) }
      : entry
  return {
    ...drawing,
    points: [
      low,
      { time: end, price: side(stop.price, -direction, low.price) },
      { time: end, price: side(target.price, direction, low.price) },
    ],
  }
}

export function remove(instrumentId: string, name: string, gone: Drawing[]) {
  const state = useDrawings.getState()
  const ids = new Set(gone.map((drawing) => drawing.id))
  state.put(
    instrumentId,
    (state.items[instrumentId] ?? []).filter((drawing) => !ids.has(drawing.id)),
  )
  useDrawings.setState({ selected: null })
  const what = gone.length === 1 ? 'Drawing' : `${gone.length} drawings`
  useToast.getState().tell({
    icon: 'trash',
    tone: 'dimmed',
    text: `${what} removed from ${name}.`,
    durationMs: 8000,
    action: {
      label: 'Undo',
      run: () => {
        const now = useDrawings.getState()
        const there = now.items[instrumentId] ?? []
        now.put(instrumentId, [
          ...gone.filter((drawing) => !there.some((kept) => kept.id === drawing.id)),
          ...there,
        ])
      },
    },
  })
}

/** The mouse, finger and keys on one chart: draws, chooses, moves and removes its drawings. */
export class DrawControl {
  readonly layer: DrawLayer
  private draft: Draft | null = null
  private drag: Drag | null = null
  private down: Pixel | null = null
  /** The press belongs to a drawing: the chart must not scroll with it. */
  private mine = false
  /** What was shown before the first zoom in. */
  private before: Before | null = null
  private readonly stops: (() => void)[] = []
  private readonly element: HTMLElement
  private readonly chart: IChartApi
  private readonly series: ISeriesApi<'Candlestick'>
  private readonly id: string
  /** Can change while the chart is open: the live snapshot may name it differently. */
  name = ''
  decimals = 2
  private readonly shown: () => Shown | null

  constructor(
    element: HTMLElement,
    chart: IChartApi,
    series: ISeriesApi<'Candlestick'>,
    instrumentId: string,
    shown: () => Shown | null,
  ) {
    this.element = element
    this.chart = chart
    this.series = series
    this.id = instrumentId
    this.shown = shown
    this.layer = new DrawLayer(() => this.scene())
    useDrawings.setState(NEW_SESSION)
    series.attachPrimitive(this.layer)
    const listen = (destination: EventTarget, type: string, handler: (event: never) => void) => {
      destination.addEventListener(type, handler as EventListener, { capture: true, passive: false })
      this.stops.push(() => {
        destination.removeEventListener(type, handler as EventListener, { capture: true })
      })
    }
    listen(element, 'pointerdown', this.onDown)
    listen(window, 'pointermove', this.onMove)
    listen(window, 'pointerup', this.onUp)
    listen(window, 'pointercancel', () => {
      this.cancel()
    })
    // the chart library scrolls on these two
    const keep = (event: Event) => {
      if (!this.mine) return
      event.stopPropagation()
      if (event.type === 'touchstart' && event.cancelable) event.preventDefault()
    }
    listen(element, 'mousedown', keep)
    listen(element, 'touchstart', keep)
    listen(window, 'keydown', this.onKey)
    this.stops.push(followOtherTabs())
    this.stops.push(
      useDrawings.subscribe((state, before) => {
        if (state.mode !== before.mode) {
          this.draft = null
          element.dataset.draw = state.mode === 'cursor' ? '' : 'tool'
        }
        if (before.kept && !state.kept)
          useToast.getState().tell({
            icon: 'warn',
            tone: 'negative',
            text: 'This browser cannot save your drawings. They will be gone when you close the page.',
          })
        this.layer.refresh()
      }),
    )
  }

  stop() {
    this.stops.forEach((undo) => {
      undo()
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
      timeframe: now.timeframe,
      decimals: this.decimals,
      x: (index) => zero + index * (one - zero),
      y: (price) => this.series.priceToCoordinate(price),
    }
  }

  private scene(): Scene {
    const out: Scene = { shapes: [], handles: [], levels: [] }
    const view = this.view()
    if (!view) return out
    const { hidden, selected, typing } = useDrawings.getState()
    if (!hidden)
      for (const kept of this.items()) {
        const drawing = this.drag?.before.id === kept.id ? this.drag.now : kept
        if (typing?.id === drawing.id) continue
        out.shapes.push(...shapesOf(drawing, view))
        const first = drawing.points[0]
        const y = drawing.tool === 'level' && first ? view.y(first.price) : null
        if (first && y !== null)
          out.levels.push({ y, text: price(first.price, this.decimals), colour: drawing.colour })
        if (drawing.id === selected) out.handles.push(...this.handles(drawing, view))
      }
    const { draft } = this
    if (draft) {
      const points = draft.next ? [...draft.points, draft.next] : draft.points
      out.shapes.push(...shapesOf({ ...draft, points }, view))
      if (!draft.done && !isBrush(draft)) out.handles.push(...this.handles({ ...draft, points }, view))
    }
    return out
  }

  private handles(drawing: { tool: Mode; points: Point[] }, view: View): Pixel[] {
    if (isBrush(drawing) || drawing.tool === 'text' || drawing.tool === 'emoji') return []
    return drawing.points.map((point) => ({
      x: drawing.tool === 'level' ? view.width / 2 : view.x(indexOf(view.bars, view.timeframe, point.time)),
      y: drawing.tool === 'vertical' ? view.height / 2 : (view.y(point.price) ?? NaN),
    }))
  }

  // ------------------------------------------------------------ where the mouse is

  private place(event: PointerEvent): Pixel {
    const rect = this.element.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  private point(position: Pixel, view: View, exact = false): Point | null {
    const place = (position.x - view.x(0)) / (view.x(1) - view.x(0))
    const index = exact ? place : Math.round(place)
    let price = this.series.coordinateToPrice(position.y) as number | null
    if (price === null) return null
    const bar = view.bars[index]
    if (!exact && bar && useDrawings.getState().magnet) {
      const prices = this.shown()?.line ? [bar.close] : [bar.open, bar.high, bar.low, bar.close]
      const away = (candidate: number) => Math.abs((view.y(candidate) ?? Infinity) - position.y)
      const near = prices.reduce((best, candidate) => (away(candidate) < away(best) ? candidate : best))
      if (away(near) <= PULL) price = near
    }
    return { time: timeAt(view.bars, view.timeframe, index), price: this.round(price) }
  }

  private round(price: number) {
    return Number(price.toFixed(this.decimals))
  }

  /** The drawing at a place, the newest first; the points of the chosen one before everything else. */
  private find(
    position: Pixel,
    view: View,
    reach: number,
  ): { drawing: Drawing; handle: number | null } | null {
    const { hidden, locked, selected } = useDrawings.getState()
    if (hidden || locked) return null
    const items = this.items()
    const chosen = items.find((drawing) => drawing.id === selected)
    if (chosen) {
      const index = this.handles(chosen, view).findIndex(
        (handle) => Math.hypot(handle.x - position.x, handle.y - position.y) <= reach + 4,
      )
      if (index >= 0) return { drawing: chosen, handle: index }
    }
    const drawing = items.findLast((item) => touches(shapesOf(item, view), position, reach))
    return drawing ? { drawing, handle: null } : null
  }

  // ------------------------------------------------------------ mouse and finger

  private readonly onDown = (event: PointerEvent) => {
    this.mine = false
    if (event.button !== 0 || !event.isPrimary) return
    const view = this.view()
    const position = this.place(event)
    if (!view || position.x < 0 || position.y < 0 || position.x > view.width || position.y > view.height)
      return
    const state = useDrawings.getState()
    if (state.typing) (document.activeElement as HTMLElement | null)?.blur() // keeps what was typed
    if (this.draft?.done) this.draft = null
    if (state.mode === 'cursor') {
      const hit = this.find(position, view, event.pointerType === 'touch' ? 14 : 6)
      useDrawings.setState({ selected: hit?.drawing.id ?? null })
      if (hit) {
        this.mine = true
        this.drag = { before: hit.drawing, now: hit.drawing, handle: hit.handle, from: position }
      }
      return
    }
    this.mine = true
    this.down = position
    const point = this.point(position, view, state.mode === 'brush')
    if (!point) return
    this.draft ??= { tool: state.mode, points: [], colour: state.colour, next: null, done: false }
    const last = this.draft.points.at(-1)
    if (last?.time === point.time && last.price === point.price) return // a double click: not two points in one place
    this.draft.points.push(point)
    this.draft.next = null
    if (this.draft.points.length === this.needs(state.mode) && this.draft.points.length > 1) this.finish(view)
    this.layer.refresh()
  }

  private needs(mode: Mode): number {
    return mode === 'measure' || mode === 'zoom' ? 2 : mode === 'cursor' ? 0 : POINTS[mode]
  }

  private readonly onMove = (event: PointerEvent) => {
    if (!event.isPrimary) return
    const { drag, draft } = this
    const inside = event.target instanceof Node && this.element.contains(event.target)
    if (!drag && !draft && !inside) return
    const view = this.view()
    if (!view) return
    const position = this.place(event)
    if (drag) {
      drag.now = this.moved(drag, position, view)
    } else if (draft && !draft.done) {
      const point = this.point(position, view, isBrush(draft))
      if (!point) return
      if (!isBrush(draft)) draft.next = this.needs(draft.tool) > 1 ? point : null
      else if (this.down && Math.hypot(position.x - this.down.x, position.y - this.down.y) >= 3) {
        draft.points.push(point)
        this.down = position
      } else return
    } else {
      if (useDrawings.getState().mode === 'cursor')
        this.element.dataset.draw = this.find(position, view, 6) ? 'hit' : ''
      return
    }
    this.layer.refresh()
  }

  private moved({ before, handle, from }: Drag, position: Pixel, view: View): Drawing {
    if (Math.hypot(position.x - from.x, position.y - from.y) < 3) return before // a click with a trembling hand
    if (handle !== null) {
      const point = this.point(position, view)
      return point ? movePoint(before, handle, point) : before
    }
    const [fromPrice, toPrice] = [
      this.series.coordinateToPrice(from.y),
      this.series.coordinateToPrice(position.y),
    ]
    if (fromPrice === null || toPrice === null) return before
    const exact = isBrush(before)
    const part = (position.x - from.x) / (view.x(1) - view.x(0))
    const shift = exact ? part : Math.round(part)
    const points = before.points.map((point) => ({
      time: shift
        ? timeAt(view.bars, view.timeframe, indexOf(view.bars, view.timeframe, point.time, exact) + shift)
        : point.time,
      price: this.round(point.price + toPrice - fromPrice),
    }))
    return { ...before, points }
  }

  private readonly onUp = (event: PointerEvent) => {
    if (!event.isPrimary) return
    const { drag, draft, down } = this
    this.drag = null
    this.down = null
    if (drag) {
      if (drag.now !== drag.before)
        this.put(this.items().map((drawing) => (drawing.id === drag.now.id ? drag.now : drawing)))
      this.layer.refresh()
      return
    }
    const view = this.view()
    if (!draft || draft.done || !down || !view) return
    if (isBrush(draft)) {
      this.finish(view)
      return
    }
    const needs = this.needs(draft.tool)
    if (needs === 1) this.finish(view)
    else if (needs === 2 && draft.points.length === 1) {
      const position = this.place(event)
      const point = this.point(position, view)
      const first = draft.points[0]
      // pressed, pulled and let go: that is both points
      if (
        !point ||
        Math.hypot(position.x - down.x, position.y - down.y) <= DRAG ||
        (first?.time === point.time && first.price === point.price)
      )
        return
      draft.points.push(point)
      this.finish(view)
    }
  }

  // ------------------------------------------------------------ a drawing is ready

  private put(items: Drawing[]) {
    useDrawings.getState().put(this.id, items)
  }

  private finish(view: View) {
    const { draft } = this
    if (!draft) return
    draft.next = null
    const state = useDrawings.getState()
    const [first, second] = draft.points
    if (draft.tool === 'measure') {
      state.pick('cursor')
      this.draft = { ...draft, done: true }
      this.layer.refresh()
      return
    }
    this.draft = null
    if (draft.tool === 'zoom') {
      state.pick('cursor')
      if (first && second) this.zoomIn(first, second, view)
      return
    }
    if (draft.tool === 'cursor' || !first) return
    if (draft.tool === 'text') {
      const [x, y] = [view.x(indexOf(view.bars, view.timeframe, first.time)), view.y(first.price) ?? 0]
      useDrawings.setState({ typing: { id: null, anchor: first, x, y, text: '' } })
      return
    }
    if (isBrush(draft) && draft.points.length < 2) return
    this.add(draft.tool, isPosition(draft) ? this.position(draft.tool, first, view) : draft.points)
  }

  private position(tool: Tool, entry: Point, view: View): Point[] {
    const entryTop = view.y(entry.price) ?? 0
    const other = this.series.coordinateToPrice(entryTop + view.height * 0.12) as number | null
    const least = 10 ** -this.decimals
    const risk = Math.max(Math.abs(entry.price - (other ?? entry.price)), least) * (tool === 'long' ? 1 : -1)
    const time = timeAt(view.bars, view.timeframe, indexOf(view.bars, view.timeframe, entry.time) + WIDE)
    return [
      entry,
      { time, price: this.round(entry.price - risk) },
      { time, price: this.round(entry.price + 2 * risk) },
    ]
  }

  private add(tool: Tool, points: Point[], text?: string) {
    const state = useDrawings.getState()
    const words = tool === 'emoji' ? state.emoji : text
    const drawing: Drawing = { id: crypto.randomUUID(), tool, points, colour: state.colour }
    this.put([...this.items(), words === undefined ? drawing : { ...drawing, text: words }])
    if (!state.stay) {
      state.pick('cursor')
      if (!state.locked) useDrawings.setState({ selected: drawing.id })
    }
  }

  /** The typed text is ready. An empty one is no drawing. */
  typed(text: string) {
    const state = useDrawings.getState()
    const { typing } = state
    if (!typing) return
    useDrawings.setState({ typing: null })
    const words = text.trim()
    if (typing.id !== null) {
      const id = typing.id
      if (words)
        this.put(this.items().map((drawing) => (drawing.id === id ? { ...drawing, text: words } : drawing)))
    } else if (words) this.add('text', [typing.anchor], words)
    else if (!state.stay) state.pick('cursor')
  }

  /** Change the words of a text that is there. */
  retype(drawing: Drawing) {
    const view = this.view()
    const anchor = drawing.points[0]
    if (!view || !anchor) return
    const [x, y] = [view.x(indexOf(view.bars, view.timeframe, anchor.time)), view.y(anchor.price) ?? 0]
    useDrawings.setState({ typing: { id: drawing.id, anchor, x, y, text: drawing.text ?? '' } })
  }

  // ------------------------------------------------------------ zoom

  private zoomIn(start: Point, end: Point, view: View) {
    const [startIndex, endIndex] = [
      indexOf(view.bars, view.timeframe, start.time),
      indexOf(view.bars, view.timeframe, end.time),
    ]
    const range = this.chart.timeScale().getVisibleLogicalRange()
    if (Math.abs(startIndex - endIndex) < 2 || start.price === end.price || !range) return
    const scale = this.series.priceScale()
    this.before ??= {
      first: view.bars[0]?.time ?? 0,
      from: range.from,
      to: range.to,
      prices: scale.options().autoScale ? null : scale.getVisibleRange(),
    }
    this.chart.timeScale().setVisibleLogicalRange({
      from: Math.min(startIndex, endIndex) - 0.5,
      to: Math.max(startIndex, endIndex) + 0.5,
    })
    scale.setVisibleRange({
      from: Math.min(start.price, end.price),
      to: Math.max(start.price, end.price),
    })
    useDrawings.setState({ zoomed: true })
  }

  /** Exactly the times and prices from before the first zoom in. */
  zoomOut() {
    const { before } = this
    const now = this.shown()
    if (before && now) {
      const added = indexOf(now.bars, now.timeframe, before.first)
      this.chart.timeScale().setVisibleLogicalRange({ from: before.from + added, to: before.to + added })
      if (before.prices) this.series.priceScale().setVisibleRange(before.prices)
      else this.series.priceScale().setAutoScale(true)
    }
    this.forgetZoom()
  }

  /** The chart goes somewhere else: there is nothing to zoom out to. */
  forgetZoom() {
    this.before = null
    useDrawings.setState({ zoomed: false })
  }

  // ------------------------------------------------------------ keys

  private cancel() {
    this.draft = null
    this.drag = null
    this.down = null
    this.layer.refresh()
  }

  private readonly onKey = (event: KeyboardEvent) => {
    if (
      event.target instanceof Element &&
      event.target.closest('input, textarea, select, [role=dialog], [role=menu]')
    )
      return
    const state = useDrawings.getState()
    if (event.key === 'Escape') {
      if (this.draft || this.drag) this.cancel()
      else if (state.mode !== 'cursor' || state.selected) state.pick('cursor')
      else return
      event.stopPropagation() // one Esc, one step back
      return
    }
    if ((event.key !== 'Delete' && event.key !== 'Backspace') || state.locked) return
    const drawing = this.items().find((item) => item.id === state.selected)
    if (!drawing) return
    event.preventDefault()
    remove(this.id, this.name, [drawing])
  }

  /** The start of the oldest drawing that reaches into the candles from `first` on: without the candles
   * before it, a sloped line would only be about right. */
  oldest(first: number): number | null {
    const starts = this.items()
      .filter((drawing) => drawing.tool !== 'level')
      .map((drawing) => ({ drawing, times: drawing.points.map((point) => point.time) }))
      .filter(
        ({ drawing, times }) =>
          drawing.tool === 'ray' || drawing.tool === 'extended' || Math.max(...times) >= first,
      )
      .map(({ times }) => Math.min(...times))
      .filter((time) => time < first)
    return starts.length ? Math.min(...starts) : null
  }
}
