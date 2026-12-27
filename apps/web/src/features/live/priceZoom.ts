import type { IChartApi, ISeriesApi } from 'lightweight-charts'

export interface PriceRange {
  from: number
  to: number
}

/** One notch of a mouse wheel is about 100 pixels: a tenth more or less. A trackpad sends many small steps. */
const PIXELS_TO_ZOOM = 1_000
/** One event never does more than this, also from a wheel that spins freely. */
const MOST_PIXELS = 300
/** A wheel that counts in lines or pages (Firefox), as the chart library counts them. */
const LINE_PIXELS = 32
const PAGE_PIXELS = 120

/** The prices after one step of the wheel: up (negative pixels) shows less, down more. The price under the
 * mouse stays where it is. */
export function zoomPrices(
  range: PriceRange,
  anchor: number,
  pixels: number,
  least: number,
  most: number,
): PriceRange {
  const size = range.to - range.from
  if (!(size > 0)) return range
  const step = Math.max(-MOST_PIXELS, Math.min(MOST_PIXELS, pixels))
  // a range that is already outside the limits (the axis was dragged) can stay or come back, not jump
  const next = Math.max(
    Math.min(least, size),
    Math.min(Math.max(most, size), size * Math.exp(step / PIXELS_TO_ZOOM)),
  )
  const factor = next / size
  return { from: anchor - (anchor - range.from) * factor, to: anchor + (range.to - anchor) * factor }
}

function pixelsOf(event: WheelEvent): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * LINE_PIXELS
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * PAGE_PIXELS
  return event.deltaY
}

/** The wheel over the price axis zooms the prices. The library has no such zoom: its wheel always zooms the
 * time. Everywhere else the wheel stays with the library. Returns what stops it. */
export function wheelOnPrices(
  element: HTMLElement,
  chart: IChartApi,
  series: ISeriesApi<'Candlestick'>,
  /** The smallest and the biggest difference between the top and the bottom price. */
  limits: () => { least: number; most: number },
): () => void {
  const onWheel = (event: WheelEvent) => {
    const bounds = element.getBoundingClientRect()
    const scale = series.priceScale()
    const x = event.clientX - bounds.left - chart.timeScale().width()
    const y = event.clientY - bounds.top
    const height = chart.panes()[0]?.getHeight() ?? 0
    if (x < 0 || x > scale.width() || y < 0 || y > height) return
    event.preventDefault()
    event.stopPropagation()
    const range = scale.getVisibleRange()
    const anchor = series.coordinateToPrice(y)
    if (!range || anchor === null || !event.deltaY) return
    const { least, most } = limits()
    scale.setVisibleRange(zoomPrices(range, anchor, pixelsOf(event), least, most)) // also ends the automatic fit
  }
  // capture: before the library's own listener, which sits on an element inside this one
  const options = { capture: true, passive: false }
  element.addEventListener('wheel', onWheel, options)
  return () => {
    element.removeEventListener('wheel', onWheel, options)
  }
}
