import type { RegistryDetail, RegistryRow } from '../shared/registry'

/** The three strategies of the backend (GET /api/v1/strategies, 27 December 2026), as it sent them. */
export const ROWS: RegistryRow[] = [
  {
    strategyId: 'gold-dual-regime',
    name: 'Gold A+B (session breakout + trend)',
    engine: 'xau-replay',
    state: 'PAPER_TRADING',
    version: 1,
    instruments: ['FX:XAUUSD'],
    timeframe: '5m + 1d',
    codeModule: 'app.strategies.gold_ab.strategy',
    lastBacktest: {
      backtestId: '32415e34-9aa6-4691-9ee6-926b86a63da2',
      version: 1,
      finishedAt: '2026-12-20T13:38:38.391250Z',
      sharpe: 1.065374909262868,
      maxDrawdownPct: -23.710775317359555,
      cagrPct: 13.938204451329629,
      profitFactor: 1.3751997637753022,
      trades: 2279,
    },
    updatedAt: '2026-12-20T13:31:05.653795Z',
  },
  {
    strategyId: 'xau-ema-trend-15m',
    name: 'XAU/USD EMA trend, 15 minutes (demo)',
    engine: 'runtime',
    state: 'PAPER_TRADING',
    version: 1,
    instruments: ['FX:XAUUSD'],
    timeframe: '15m',
    codeModule: 'app.strategies.ema_trend.strategy',
    lastBacktest: null,
    updatedAt: '2026-12-20T13:31:05.665982Z',
  },
  {
    strategyId: 'gold-petal-plan-b',
    name: 'Gold Petal Plan B',
    engine: 'gold-petal',
    state: 'PAPER_TRADING',
    version: 1,
    instruments: ['MCX:GOLDPETAL'],
    timeframe: '1m',
    codeModule: 'app.gold_petal',
    lastBacktest: null,
    updatedAt: '2026-12-26T21:23:03.692101Z',
  },
]

/** GET /api/v1/strategies/{id}: the row plus its description, rules (left out here) and versions. */
export function rowOf(id: string): RegistryRow {
  const row = ROWS.find((r) => r.strategyId === id)
  if (!row) throw new Error(`no test strategy ${id}`)
  return row
}

export function detailOf(id: string, change: Partial<RegistryDetail> = {}): RegistryDetail {
  return { ...rowOf(id), description: '', pausedFrom: null, spec: null, versions: [], ...change }
}
