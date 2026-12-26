import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { useDesk } from '@desk/live-stream'
import { ErrorBanner, Ico, Loading, PageHeader } from '@desk/ui-kit'
import { num, pct } from '@desk/ui-kit/format'
import {
  ENGINE_LABEL,
  engineOf,
  STATE_LABEL,
  useRegistry,
  type LifecycleState,
  type RegistryRow,
} from '../../shared/registry'
import { openTrades } from './hub'
import { StateChip } from './StateChip'
import './strategy.css'

/** One row of the hub: a strategy of any engine. */
export interface HubRow {
  key: string
  to: string
  name: string
  sub: string
  engine: string
  instruments: string
  timeframe: string
  state: LifecycleState
  status: string
  lastBacktest: string
  /** Open trades now, from Live Trades (null when the backend does not serve it). */
  open: number | null
}

const FILTERS: (LifecycleState | 'ALL')[] = [
  'ALL',
  'PAPER_TRADING',
  'PAUSED',
  'BACKTESTED',
  'APPROVED',
  'SPEC_CONFIRMED',
  'DRAFT',
  'LIVE',
  'RETIRED',
]

function lastBacktest(r: RegistryRow): string {
  const b = r.lastBacktest
  if (!b) return 'not run yet'
  return `Sharpe ${num(b.sharpe ?? null)} · DD ${pct(b.maxDrawdownPct === null ? null : Math.abs(b.maxDrawdownPct))}`
}

/** Every strategy in one list: the registry, the XAU/USD replay strategies and Gold Petal Plan B. */
export function StrategiesHub() {
  const registry = useRegistry()
  const live = useDesk((s) => s.live)
  const navigate = useNavigate()
  const [filter, setFilter] = useState<LifecycleState | 'ALL'>('ALL')
  const [query, setQuery] = useState('')
  const open = useMemo(() => openTrades(live), [live])

  const rows = useMemo<HubRow[]>(
    () =>
      (registry.data ?? []).map((r) => ({
        key: r.strategyId,
        to: `/strategies/${encodeURIComponent(r.strategyId)}`,
        name: r.name,
        sub: `${r.strategyId} · v${String(r.version ?? '-')}`,
        engine: ENGINE_LABEL[engineOf(r)],
        instruments: r.instruments.join(', '),
        timeframe: r.timeframe,
        state: r.state,
        status: STATE_LABEL[r.state],
        lastBacktest: lastBacktest(r),
        open: open ? (open.get(r.strategyId) ?? 0) : null,
      })),
    [registry.data, open],
  )

  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const r of rows) c.set(r.state, (c.get(r.state) ?? 0) + 1)
    return c
  }, [rows])

  const q = query.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (filter === 'ALL' || r.state === filter) &&
      `${r.name} ${r.sub} ${r.engine} ${r.instruments} ${r.status}`.toLowerCase().includes(q),
  )
  const paper = counts.get('PAPER_TRADING') ?? 0

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        title="Strategies"
        subtitle={`${String(rows.length)} strategies · ${String(paper)} in paper trading · LIVE off`}
        actions={
          <>
            <input
              className="input"
              style={{ width: 280 }}
              type="search"
              aria-label="Search strategies"
              placeholder="Search name, instrument or state"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
              }}
            />
          </>
        }
      />
      <div className="row" role="group" aria-label="Filter by state">
        {FILTERS.filter((f) => f === 'ALL' || counts.has(f)).map((f) => (
          <button
            key={f}
            type="button"
            className="chip"
            aria-pressed={filter === f}
            style={
              filter === f
                ? { background: 'var(--panel-2)', borderColor: 'var(--border-strong)', color: 'var(--text)' }
                : undefined
            }
            onClick={() => {
              setFilter(f)
            }}
          >
            {f === 'ALL' ? 'All' : STATE_LABEL[f]}{' '}
            <span className="num muted">{f === 'ALL' ? rows.length : counts.get(f)}</span>
          </button>
        ))}
      </div>
      <ErrorBanner error={registry.error} />
      {registry.isPending ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                {['Strategy', 'Engine', 'Instruments', 'TF', 'State', 'Open trades', 'Last backtest', ''].map(
                  (c) => (
                    <th key={c || 'go'} scope="col" className={c === 'Open trades' ? 'right' : undefined}>
                      {c}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.key}
                  className="selectable"
                  tabIndex={0}
                  aria-label={`${r.name}, ${r.status}`}
                  onClick={(e) => {
                    if (!(e.target as Element).closest('a')) void navigate(r.to)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void navigate(r.to)
                  }}
                >
                  <td>
                    <Link to={r.to} style={{ fontWeight: 600, color: 'var(--text)', textDecoration: 'none' }}>
                      {r.name}
                    </Link>
                    <div className="muted num">{r.sub}</div>
                  </td>
                  <td className="muted">{r.engine}</td>
                  <td className="num">{r.instruments}</td>
                  <td className="num">{r.timeframe}</td>
                  <td>
                    <StateChip state={r.state} />
                  </td>
                  <td className="right num">{r.open ?? '–'}</td>
                  <td className="num muted">{r.lastBacktest}</td>
                  <td className="right muted">
                    <Ico name="right" />
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={8} className="muted">
                    No strategy matches.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
