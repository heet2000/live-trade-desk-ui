import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useDesk } from '@desk/live-stream'
import { ErrorBanner, Ico, Loading, PageHeader } from '@desk/ui-kit'
import { ENGINE_LABEL, STATE_LABEL, useRegistry, type LifecycleState } from '../../shared/registry'
import { openTrades } from './hub'
import { StateChip } from './StateChip'
import './strategy.css'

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

/** Every strategy the backend registered, one banner each; a banner opens the strategy's rules (PDF). */
export function StrategiesHub() {
  const registry = useRegistry()
  const live = useDesk((s) => s.live)
  const [filter, setFilter] = useState<LifecycleState | 'ALL'>('ALL')
  const [query, setQuery] = useState('')
  const open = useMemo(() => openTrades(live), [live])
  const rows = useMemo(() => registry.data ?? [], [registry.data])

  const counts = useMemo(() => {
    const c = new Map<string, number>()
    for (const r of rows) c.set(r.state, (c.get(r.state) ?? 0) + 1)
    return c
  }, [rows])

  const q = query.trim().toLowerCase()
  const shown = rows.filter(
    (r) =>
      (filter === 'ALL' || r.state === filter) &&
      [r.name, r.strategyId, ENGINE_LABEL[r.engine], r.instruments.join(' '), STATE_LABEL[r.state]]
        .join(' ')
        .toLowerCase()
        .includes(q),
  )
  const paper = counts.get('PAPER_TRADING') ?? 0

  return (
    <div className="stack st-list" style={{ gap: 16 }}>
      <PageHeader
        title="Strategies"
        subtitle={`${String(rows.length)} registered · ${String(paper)} in paper trading · open one to read its rules`}
        actions={
          <input
            className="input"
            style={{ width: 280, maxWidth: '100%' }}
            type="search"
            aria-label="Search strategies"
            placeholder="Search name, instrument or state"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
            }}
          />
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
      ) : shown.length ? (
        <ul className="st-grid" aria-label="Registered strategies">
          {shown.map((r) => {
            const trades = open ? (open.get(r.strategyId) ?? 0) : null
            return (
              <li key={r.strategyId}>
                <Link
                  className="st-card"
                  data-state={r.state}
                  to={`/strategies/${encodeURIComponent(r.strategyId)}`}
                  aria-label={`${r.name}, ${STATE_LABEL[r.state]}: read its rules`}
                >
                  <div className="st-top">
                    <h2 className="st-name">{r.name}</h2>
                    <StateChip state={r.state} />
                  </div>
                  <dl className="st-facts">
                    <dt>Engine</dt>
                    <dd>{ENGINE_LABEL[r.engine]}</dd>
                    <dt>Trades</dt>
                    <dd className="num">
                      {r.instruments.join(', ')} · {r.timeframe}
                    </dd>
                    <dt>Open trades</dt>
                    <dd className="num">{trades ?? '–'}</dd>
                    <dt>Id</dt>
                    <dd className="num muted">
                      {r.strategyId}
                      {r.version === null ? '' : ` · v${String(r.version)}`}
                    </dd>
                  </dl>
                  <span className="st-open">
                    Read the rules (PDF) <Ico name="right" />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted">
          {rows.length ? 'No strategy matches.' : 'The backend has no registered strategy.'}
        </p>
      )}
    </div>
  )
}
