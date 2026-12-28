import { expect, it } from 'vitest'

import { addMonths, inrShort, level, monthName, todayInIndia, weeks } from './pnlCalendar'

it('weeks: Monday first, with the days of other months left empty', () => {
  const decoder = weeks('2026-12') // 1 December 2026 is a Tuesday
  expect(decoder).toHaveLength(5)
  expect(decoder[0]?.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02'])
  expect(decoder[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null])
  expect(weeks('2027-02')).toHaveLength(4) // 28 days from a Monday
  expect(weeks('2028-02').flat().filter(Boolean)).toHaveLength(29)
  expect(weeks('2027-08')).toHaveLength(6) // from a Sunday
})

it('months follow each other over the new year', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(addMonths('2027-01', -1)).toBe('2026-12')
  expect(monthName('2026-12')).toBe('December 2026')
})

it('the bigger the result, the darker the day', () => {
  expect([10, 250, 251, -500, 750, -751, 1000].map((result) => level(result, 1000))).toEqual([
    1, 1, 2, 2, 3, 4, 4,
  ])
  expect(level(0.3, 1000)).toBe(0)
  expect(level(5, 0)).toBe(0)
})

it('short amounts for a phone', () => {
  expect([0, 840, -999.6, -1240, 9_960, 12_345, 99_600, -210_000].map(inrShort)).toEqual([
    ...['₹0', '+₹840', '−₹1k', '−₹1.2k', '+₹10k', '+₹12k', '+₹1L', '−₹2.1L'],
  ])
})

it("today is India's date", () => {
  expect(todayInIndia(new Date('2026-12-27T18:29:00Z'))).toBe('2026-12-27')
  expect(todayInIndia(new Date('2026-12-27T18:31:00Z'))).toBe('2026-12-28')
})
