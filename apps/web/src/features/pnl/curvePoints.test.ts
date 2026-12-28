import { describe, expect, it } from 'vitest'

import type { PnlDay } from '../../shared/strategyPnl'
import { biggestFall, curve, daysOf, labelPlaces, scaleOf } from './curvePoints'

const result = (day: string, pnl: number): PnlDay => ({ day, pnl, trades: 1, won: 0, lost: 0 })
const days = [
  result('2025-12-20', 500),
  result('2026-11-28', -700),
  result('2026-11-30', 900),
  result('2026-12-28', -300),
]

describe('the return curve', () => {
  it('adds the days up', () => {
    expect(curve(days).map((point) => point.sum)).toEqual([500, -200, 700, 400])
  })

  it('takes the days of the last months, counted back from today', () => {
    const count = (period: '1' | '3' | '12' | 'all') => daysOf(days, period, '2026-12-28').length
    expect([count('1'), count('3'), count('12'), count('all')]).toEqual([2, 3, 3, 4])
  })

  it('finds the biggest fall from a high to a later low, also from the start', () => {
    expect(biggestFall(days)).toBe(-700)
    expect(biggestFall([result('2026-12-01', -40), result('2026-12-02', 90)])).toBe(-40)
    expect(biggestFall([result('2026-12-01', 90)])).toBe(0)
    expect(biggestFall([])).toBe(0)
  })
})

describe('the scale beside it', () => {
  it('has round amounts that reach over every value, always with 0', () => {
    expect(scaleOf([0, 200])).toEqual([0, 50, 100, 150, 200])
    expect(scaleOf([0, 1390, -1100])).toEqual([-2000, -1000, 0, 1000, 2000])
    expect(scaleOf([500, 700])[0]).toBe(0)
    expect(scaleOf([0]).length).toBeGreaterThan(1) // no result yet: still a scale, no division by zero
  })

  it('has as many days under it as there is room for, with the first and the last', () => {
    expect(labelPlaces(10, 3)).toEqual([0, 5, 9])
    expect(labelPlaces(2, 3)).toEqual([0, 1])
    expect(labelPlaces(0, 3)).toEqual([])
  })
})
