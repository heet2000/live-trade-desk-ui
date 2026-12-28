import { expect, it } from 'vitest'

import { dayName, monthName, shortDay } from './days'
import { inWords } from './words'

it('puts names in a sentence', () => {
  expect([[], ['A'], ['A', 'B'], ['A', 'B', 'C']].map(inWords)).toEqual(['', 'A', 'A and B', 'A, B and C'])
})

it('writes a day in India as it is, in every time zone of the browser', () => {
  expect([dayName('2026-12-24'), shortDay('2026-12-24')]).toEqual(['24 Dec 2026', '24 Dec'])
  expect([monthName('2026-12'), monthName('2027-01')]).toEqual(['December 2026', 'January 2027'])
})
