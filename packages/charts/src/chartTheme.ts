import { ColorType, CrosshairMode, type DeepPartial, type ChartOptions, type Time } from 'lightweight-charts'

import type { TimeZone } from '@desk/ui-kit/format'

let probe: HTMLSpanElement | null = null

/** A theme colour as rgb(): the tokens use light-dark(), which only a colour property resolves, so read it
 * through a hidden element's `color` (canvas charts cannot use CSS variables themselves). */
export function cssVar(name: string): string {
  if (!probe?.isConnected) {
    probe = document.createElement('span')
    probe.style.display = 'none'
    document.documentElement.appendChild(probe)
  }
  probe.style.color = `var(${name})`
  return getComputedStyle(probe).color || '#888'
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(tz: TimeZone, withDate: boolean): Intl.DateTimeFormat {
  const key = `${tz}-${String(withDate)}`
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hourCycle: 'h23',
      ...(withDate ? { month: 'short', day: 'numeric' } : {}),
      hour: '2-digit',
      minute: '2-digit',
    })
    fmtCache.set(key, f)
  }
  return f
}

/** Chart colours from the CSS theme, and axis labels in the chosen time zone (timestamps stay UTC). */
export function chartOptions(tz: TimeZone): DeepPartial<ChartOptions> {
  const label = (time: Time, withDate: boolean) => {
    if (typeof time === 'number')
      return fmt(tz, withDate)
        .format(time * 1000)
        .replace(',', '')
    if (typeof time === 'string') return time
    return `${String(time.year)}-${String(time.month).padStart(2, '0')}-${String(time.day).padStart(2, '0')}`
  }
  return {
    autoSize: true,
    layout: {
      background: { type: ColorType.Solid, color: 'transparent' },
      textColor: cssVar('--muted'),
      fontFamily: 'Inter, system-ui, sans-serif',
      attributionLogo: false,
    },
    grid: { vertLines: { color: cssVar('--chart-grid') }, horzLines: { color: cssVar('--chart-grid') } },
    rightPriceScale: { borderColor: cssVar('--border') },
    timeScale: {
      borderColor: cssVar('--border'),
      timeVisible: true,
      secondsVisible: false,
      tickMarkFormatter: (time: Time) => label(time, false),
    },
    crosshair: { mode: CrosshairMode.Normal },
    localization: { timeFormatter: (time: Time) => label(time, true) },
  }
}
