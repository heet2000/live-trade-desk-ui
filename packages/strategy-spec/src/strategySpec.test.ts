import { describe, expect, it } from 'vitest'

import { StrategySpecSchema } from './strategySpec.gen'

const spec = {
  schemaVersion: 1,
  strategyId: 'nifty-orb-15m',
  version: 1,
  name: 'NIFTY opening range breakout',
  instruments: ['NSE:NIFTY'],
  timeframe: '15m',
  indicators: [{ id: 'orb', kind: 'opening_range', minutes: 15 }],
  entries: [{ id: 'long', kind: 'breakout', side: 'long', when: 'close above the range', level: 'orb' }],
  exits: { stopLoss: { kind: 'points', value: 40 }, takeProfit: { kind: 'r_multiple', value: 2 } },
  sizing: { kind: 'fixed_lots', lots: 1 },
  limits: { maxTradesPerDay: 2, maxOpenPositions: 1, dailyLossPercent: 2, maxDrawdownPercent: 15 },
}

describe('StrategySpec Zod schema (generated from the backend JSON Schema)', () => {
  it('accepts a valid spec', () => {
    expect(StrategySpecSchema.safeParse(spec).success).toBe(true)
  })

  it('rejects a bad timeframe, an unknown rule kind and extra fields', () => {
    expect(StrategySpecSchema.safeParse({ ...spec, timeframe: '2m' }).success).toBe(false)
    expect(StrategySpecSchema.safeParse({ ...spec, exits: { stopLoss: { kind: 'teleport' } } }).success).toBe(
      false,
    )
    expect(StrategySpecSchema.safeParse({ ...spec, extra: 1 }).success).toBe(false)
    expect(StrategySpecSchema.safeParse({ ...spec, strategyId: 'Bad Id' }).success).toBe(false)
  })
})
