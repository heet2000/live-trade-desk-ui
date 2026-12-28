import { expect, it } from 'vitest'

import { addMonths, isWeekend, shortAmount, strength, todayInIndia, weeks } from './pnlCalendar'

it('weeks: Monday first, with the days of other months left empty', () => {
  const december = weeks('2026-12', true) // 1 December 2026 is a Tuesday
  expect(december).toHaveLength(5)
  expect(december[0]?.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02'])
  expect(december[4]).toEqual([
    ...['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
    ...[null, null, null],
  ])
  expect(weeks('2027-02', true)).toHaveLength(4) // 28 days from a Monday
  expect(weeks('2028-02', true).flat().filter(Boolean)).toHaveLength(29)
  expect(weeks('2027-08', true)).toHaveLength(6) // from a Sunday
})

it('weeks without the weekend: five days, and no week that has only a Saturday or Sunday', () => {
  expect(weeks('2026-12', false)[0]).toEqual([
    null,
    ...['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
  ])
  const august = weeks('2027-08', false)
  expect(august).toHaveLength(5)
  expect(august[0]?.[0]).toBe('2027-08-02')
  expect(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map(isWeekend)).toEqual([
    ...[false, true, true, false],
  ])
})

it('months follow each other over the new year', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(addMonths('2027-01', -1)).toBe('2026-12')
})

it('the bigger the result, the stronger the colour of the day', () => {
  expect([1000, -500, 1].map((result) => strength(result, 1000))).toEqual([44, 29, 14])
  expect(strength(0.3, 1000)).toBe(0)
  expect(strength(5, 0)).toBe(0)
})

it('short amounts for a narrow cell', () => {
  expect([0, 840, -999.6, -1240, 9_960, 12_345, 99_600, -210_000].map(shortAmount)).toEqual([
    ...['0', '+840', '−1,000', '−1,240', '+9,960', '+12k', '+1L', '−2.1L'],
  ])
})

it("today is India's date", () => {
  expect(todayInIndia(new Date('2026-12-27T18:29:00Z'))).toBe('2026-12-27')
  expect(todayInIndia(new Date('2026-12-27T18:31:00Z'))).toBe('2026-12-28')
})
