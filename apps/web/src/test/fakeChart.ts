/** Stands in for lightweight-charts in unit tests: jsdom has no canvas. It keeps what the page draws.
 * The real library runs in the browser tests (e2e). */

import type { ISeriesPrimitive, SeriesAttachedParameter } from 'lightweight-charts'

interface Point {
  time: number
  [k: string]: unknown
}

export class FakeSeries {
  data: Point[] = []
  options: Record<string, unknown> = {}
  setData(d: Point[]) {
    d.forEach((p, i) => {
      const before = d[i - 1]
      if (before && before.time >= p.time) throw new Error('data must be in ascending order')
    })
    this.data = [...d]
  }
  update(p: Point) {
    const last = this.data.at(-1)
    if (last && p.time < last.time) throw new Error('Cannot update oldest data')
    if (last?.time === p.time) this.data[this.data.length - 1] = p
    else this.data.push(p)
  }
  applyOptions(o: Record<string, unknown>) {
    Object.assign(this.options, o)
  }
  /** The price scale: one pixel is one, 200 at the top. */
  range: Range | 'auto' = 'auto'
  priceScale() {
    return {
      applyOptions: () => undefined,
      setVisibleRange: (r: Range) => (this.range = r),
      setAutoScale: () => (this.range = 'auto'),
    }
  }
  priceToCoordinate = (p: number) => 200 - p
  coordinateToPrice = (y: number) => 200 - y
  primitive: ISeriesPrimitive | null = null
  attachPrimitive(p: ISeriesPrimitive) {
    this.primitive = p
    p.attached?.({ requestUpdate: () => p.updateAllViews?.() } as SeriesAttachedParameter)
  }
}

interface Range {
  from: number
  to: number
}

export class FakeChart {
  static last: FakeChart | null = null
  series: Record<string, FakeSeries> = {}
  options: Record<string, unknown> = {}
  screenshots = 0
  removed = false
  range: Range = { from: 500, to: 600 }
  crosshair: (m: { time?: number }) => void = () => undefined
  scroll: (r: Range) => void = () => undefined
  constructor() {
    FakeChart.last = this
  }
  addSeries(kind: string) {
    return (this.series[kind] = new FakeSeries())
  }
  applyOptions(o: Record<string, unknown>) {
    Object.assign(this.options, o)
  }
  subscribeCrosshairMove(f: (m: { time?: number }) => void) {
    this.crosshair = f
  }
  timeScale() {
    return {
      subscribeVisibleLogicalRangeChange: (f: (r: Range) => void) => (this.scroll = f),
      getVisibleLogicalRange: () => this.range,
      setVisibleLogicalRange: (r: Range) => (this.range = r),
      scrollPosition: () => 0,
      scrollToPosition: () => undefined,
      coordinateToTime: () => null,
      width: () => 800,
      logicalToCoordinate: (i: number) => i * 10,
      options: () => ({ barSpacing: 8 }),
    }
  }
  panes() {
    return [{ getHeight: () => 400 }]
  }
  takeScreenshot() {
    this.screenshots++
    const el = document.createElement('canvas')
    el.animate = () => ({}) as Animation
    return el
  }
  remove() {
    this.removed = true
  }
}

export const createChart = () => new FakeChart()
export const CandlestickSeries = 'candles'
export const LineSeries = 'line'
export const HistogramSeries = 'volume'
export const CrosshairMode = { Normal: 0, Magnet: 1 }
export const TickMarkType = { Year: 0, Month: 1, DayOfMonth: 2, Time: 3, TimeWithSeconds: 4 }
