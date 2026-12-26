import { describe, expect, it } from 'vitest'

import { ruleSections, words } from './rules'

describe('strategy rules from the backend', () => {
  it('labels keys in plain words', () => {
    expect(words('maxTradesPerDay')).toBe('Max trades per day')
    expect(words('slippage_ticks')).toBe('Slippage ticks')
  })

  it('shows every section the spec has, values as sent', () => {
    const sections = ruleSections({
      strategyId: 'x',
      version: 3,
      instruments: ['MCX:GOLDPETAL'],
      timeframe: '5m',
      indicators: [{ id: 'fast', kind: 'ema', period: 9, source: 'close' }],
      entries: [
        { id: 'e1', kind: 'cross', side: 'both', when: 'Fast EMA crosses slow', fast: 'fast', slow: 'slow' },
      ],
      exits: { stopLoss: { kind: 'atr', multiple: 1.5 }, takeProfit: null },
      sizing: { kind: 'risk_percent', value: 0.5 },
      limits: { maxTradesPerDay: 5, allowOvernight: false },
    })
    expect(sections.map((s) => s.title)).toEqual([
      'Basics',
      'Indicators',
      'Entry rules',
      'Exits',
      'Position size',
      'Limits',
    ])
    expect(sections[0]?.rows).toContainEqual({ label: 'Instruments', value: 'MCX:GOLDPETAL' })
    expect(sections[1]?.rows[0]).toEqual({ label: 'fast', value: 'Kind ema · Period 9 · Source close' })
    expect(sections[2]?.rows[0]?.value).toContain('When Fast EMA crosses slow')
    expect(sections[3]?.rows).toEqual([
      { label: 'Stop loss', value: 'Kind atr · Multiple 1.5' },
      { label: 'Take profit', value: '–' },
    ])
    expect(sections[5]?.rows).toContainEqual({ label: 'Allow overnight', value: 'no' })
  })

  it('nothing to show without a spec', () => {
    expect(ruleSections(null)).toEqual([])
  })
})
