import { describe, expect, it } from 'vitest'

import { instrument, trade } from '../../test/liveData'
import { planText, planWhy, tradeLines, type PlannedEntry } from './tradeLines'

const plan = (over: Partial<PlannedEntry> = {}): PlannedEntry => ({
  strategyId: 'any-strategy',
  strategyName: 'Breakout',
  side: 'buy',
  price: 12450,
  trigger: 'touch',
  candle: null,
  note: '',
  ...over,
})

describe('the words of a next entry', () => {
  it('are the same for every instrument and strategy, with the decimals of the instrument', () => {
    expect(planText(instrument(), plan())).toBe('Buy above 12,450')
    expect(planText(instrument({ priceDecimals: 2 }), plan({ side: 'sell', price: 24000.5 }))).toBe(
      'Sell below 24,000.50',
    )
  })

  it('say when the trade opens and where the price comes from', () => {
    expect(planWhy(plan())).toBe('as soon as the price is there')
    expect(planWhy(plan({ trigger: 'candle_close', candle: '5m', note: 'Checkpoint 10:30' }))).toBe(
      'after a 5m candle closes there · Checkpoint 10:30',
    )
    expect(planWhy(plan({ trigger: 'candle_close' }))).toBe('after a candle closes there')
  })
})

describe('the lines on the chart', () => {
  it('has a dashed line per next entry; its key stays the same when the price moves', () => {
    const [first] = tradeLines(instrument({ trades: [], plannedEntries: [plan()] }), null)
    const [second] = tradeLines(instrument({ trades: [], plannedEntries: [plan({ price: 12470 })] }), null)
    expect(first).toMatchObject({ price: 12450, title: 'Breakout buy above', tone: 'buy', planned: true })
    expect(second).toEqual({ ...first, price: 12470 })
  })

  it('says so on the line while new trades are held back', () => {
    const [line] = tradeLines(instrument({ trades: [], plannedEntries: [plan({ heldBack: true })] }), null)
    expect(line).toMatchObject({ price: 12450, title: 'Breakout buy above, on hold', planned: true })
  })

  it('has the entry, stop and target of the only trade', () => {
    const lines = tradeLines(instrument({ trades: [trade()] }), null)
    expect(lines.map((line) => [line.title, line.price, line.tone])).toEqual([
      ['Bought 3 g, HAB', 9800, 'buy'],
      ['HAB stop', 9750, 'stop'],
      ['HAB target', 9900, 'target'],
    ])
  })

  it('of several trades shows every entry, and the levels of the chosen one', () => {
    const trades = [trade(), trade({ tradeKey: 'gp-2', side: 'sell', strategyName: 'MRB', target: null })]
    const titles = (chosen: string | null) =>
      tradeLines(instrument({ trades }), chosen).map((line) => line.title)
    expect(titles(null)).toEqual(['Bought 3 g, HAB', 'Sold 3 g, MRB'])
    expect(titles('gp-2')).toEqual(['Bought 3 g, HAB', 'Sold 3 g, MRB', 'MRB stop'])
  })

  it('an older backend that sends no next entries still gets its trades drawn', () => {
    expect(tradeLines(instrument({ trades: [] }), null)).toEqual([])
  })
})
