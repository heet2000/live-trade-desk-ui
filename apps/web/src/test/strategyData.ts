import type { Strategy } from '../shared/registry'

/** The backend's one strategy, as GET /api/v1/strategies/{id} sends it. */
export const PLAN_B: Strategy = {
  strategyId: 'gold-petal-plan-b',
  name: 'Gold Petal Plan B',
  state: 'PAPER_TRADING',
  version: 1,
  instruments: ['MCX:GOLDPETAL'],
  timeframe: '1m',
  updatedAt: '2026-12-26T21:23:03.692101Z',
}
