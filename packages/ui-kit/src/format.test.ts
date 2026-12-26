import { describe, expect, it } from 'vitest'

import { dateTime, duration, money, pct, price, rMult, signClass, timeOf } from './format'

describe('format', () => {
  it('formats prices and money with a real minus sign', () => {
    expect(price(2612.4)).toBe('2,612.40')
    expect(money(-279)).toBe('−279.00')
    expect(money(1047, true)).toBe('+1,047.00')
    expect(pct(-6.94, 1)).toBe('−6.9%')
    expect(rMult(2)).toBe('+2.0R')
    expect(price(null)).toBe('–')
  })

  it('shows one UTC instant in New York, UTC and India time', () => {
    const ms = Date.UTC(2025, 0, 15, 14, 30) // 14:30 UTC in winter
    expect(timeOf(ms, 'UTC')).toBe('14:30')
    expect(timeOf(ms, 'America/New_York')).toBe('09:30')
    expect(timeOf(ms, 'Asia/Kolkata')).toBe('20:00')
    expect(dateTime(ms, 'America/New_York')).toBe('2025-01-15 09:30')
  })

  it('follows New York daylight saving time', () => {
    expect(timeOf(Date.UTC(2025, 6, 15, 13, 30), 'America/New_York')).toBe('09:30')
  })

  it('classifies signs and durations', () => {
    expect(signClass(1)).toBe('pos')
    expect(signClass(-1)).toBe('neg')
    expect(signClass(0)).toBe('')
    expect(duration(45)).toBe('45 min')
    expect(duration(135)).toBe('2 h 15 min')
    expect(duration(60 * 50)).toBe('2 d 2 h')
  })
})
