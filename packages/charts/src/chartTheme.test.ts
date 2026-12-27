import { afterEach, describe, expect, it } from 'vitest'

import { chartOptions, cssVar } from './chartTheme'

afterEach(() => {
  document.documentElement.style.removeProperty('--chart-test')
})

describe('chart colours', () => {
  it('resolves a token through a hidden element, so light-dark() tokens work on canvas', () => {
    document.documentElement.style.setProperty('--chart-test', 'rgb(1, 2, 3)')
    expect(cssVar('--chart-test')).toBe('rgb(1, 2, 3)')
    const probes = [...document.documentElement.children].filter(
      (el) => el instanceof HTMLSpanElement && el.style.display === 'none',
    )
    expect(probes).toHaveLength(1)
    // the probe is reused, not added again
    cssVar('--chart-test')
    expect(
      [...document.documentElement.children].filter(
        (el) => el instanceof HTMLSpanElement && el.style.display === 'none',
      ),
    ).toHaveLength(1)
  })
})

describe('chart options', () => {
  type Fmt = (t: unknown) => string
  const formatters = (tz: Parameters<typeof chartOptions>[0]) => {
    const o = chartOptions(tz)
    return {
      tick: o.timeScale?.tickMarkFormatter as unknown as Fmt,
      full: o.localization?.timeFormatter as unknown as Fmt,
    }
  }

  it('labels a UTC timestamp in the chosen time zone (axis: time; crosshair: date and time)', () => {
    const t = Date.UTC(2026, 11, 24, 14, 5) / 1000
    const ny = formatters('America/New_York')
    expect(ny.tick(t)).toBe('09:05')
    expect(ny.full(t)).toBe('Dec 24 09:05')
    const ist = formatters('Asia/Kolkata')
    expect(ist.tick(t)).toBe('19:35')
  })

  it('passes day strings through and writes business days as YYYY-MM-DD', () => {
    const { tick } = formatters('UTC')
    expect(tick('2026-12-24')).toBe('2026-12-24')
    expect(tick({ year: 2026, month: 3, day: 7 })).toBe('2026-03-07')
  })

  it('takes its colours from the theme and hides the attribution logo', () => {
    document.documentElement.style.setProperty('--chart-test', 'rgb(1, 2, 3)')
    const o = chartOptions('UTC')
    expect(o.layout?.attributionLogo).toBe(false)
    expect(o.timeScale?.timeVisible).toBe(true)
    expect(typeof o.layout?.textColor).toBe('string')
  })
})
