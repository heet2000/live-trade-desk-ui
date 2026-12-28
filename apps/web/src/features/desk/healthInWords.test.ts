import { expect, it } from 'vitest'

import type { HealthPart, PriceFeedToday } from './deskQueries'
import { healthInWords } from './healthInWords'

const part = (name: string, status: HealthPart['status'] = 'ok'): HealthPart => ({
  ...{ key: name, name, status, message: '', lastSeen: null },
})
const feed = (...drops: string[]): PriceFeedToday => ({
  opensAt: null,
  closesAt: null,
  staleAfterS: 10,
  drops,
})
const clock = (iso: string) => iso.slice(11, 16)
const twoDrops = feed('2026-01-05T04:00:00Z', '2026-01-05T05:30:00Z')

it('says that everything works', () => {
  expect(healthInWords([part('A'), part('B')], feed(), clock)).toEqual({
    ...{ tone: 'positive', title: 'All 2 parts work', text: 'The price feed did not drop today.' },
  })
  expect(healthInWords([part('A')], null, clock).text).toBe('Nothing needs a look.')
})

it('says how often the price feed dropped, though it works again', () => {
  const twice = healthInWords([part('A')], twoDrops, clock)
  expect(twice).toMatchObject({
    ...{ tone: 'warn', title: 'All 1 parts work, but the price feed dropped 2 times today' },
  })
  expect(twice.text).toContain('older than 10 s')
  expect(twice.text).toContain('Last drop: 05:30.')
  expect(healthInWords([part('A')], feed('2026-01-05T04:00:00Z'), clock).title).toContain('dropped once')
})

it('names the parts that need a look, and is red only when one is down', () => {
  expect(healthInWords([part('A', 'warning'), part('B')], feed(), clock)).toEqual({
    ...{ tone: 'warn', title: '1 of 2 parts needs a look', text: 'A. Every other part works.' },
  })
  expect(healthInWords([part('A', 'warning'), part('B', 'down')], twoDrops, clock)).toEqual({
    ...{ tone: 'negative', title: '2 of 2 parts need a look' },
    text: 'A and B. Also, the price feed dropped 2 times today.',
  })
})
