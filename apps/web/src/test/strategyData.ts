import type { Schemas } from '@desk/api-client'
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

const facts = (entry: string, stop: string) => [
  { label: 'Entry', text: entry },
  { label: 'Stop', text: stop },
]
/** Its rules, as GET /api/v1/strategies/{id}/rules sends them: one waits for a price, one for a time. */
export const PLAN_B_RULES: Schemas['StrategyRules'] = {
  ...{ strategyId: PLAN_B.strategyId, shortName: 'Plan B', version: 1 },
  rules: [
    {
      ...{ name: 'HAB', longName: 'High of a bar', strategyName: 'HAB', chapter: 2, opensAt: null },
      ...{ idea: 'It follows a new high.', sides: ['buy', 'sell'] },
      summary: [{ label: 'Stop', text: 'Trails' }],
      facts: facts('A close over the high', 'Trails'),
    },
    {
      ...{ name: 'Trend Trade', longName: 'Long trend', strategyName: 'Trend', chapter: 3 },
      ...{ idea: 'It stays with a long trend.', sides: ['buy'], opensAt: 'daily close' },
      summary: [{ label: 'Stop', text: 'Fixed' }],
      facts: facts('The daily close', 'Fixed'),
    },
  ],
  chapters: [
    { number: 1, title: 'The plan', page: 1 },
    { number: 2, title: 'HAB', page: 4 },
  ],
}
