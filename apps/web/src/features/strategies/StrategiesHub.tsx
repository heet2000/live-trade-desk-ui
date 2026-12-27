import { useMemo } from 'react'
import { Link } from 'react-router'

import { useDesk } from '@desk/live-stream'
import { ErrorBanner, Ico, Loading, PageHeader } from '@desk/ui-kit'
import { STATE_LABEL, useRegistry } from '../../shared/registry'
import { openTrades } from './hub'
import { StateChip } from './StateChip'
import './strategy.css'

/** Every strategy the backend trades, one banner each; a banner opens the strategy's rules (PDF). */
export function StrategiesHub() {
  const registry = useRegistry()
  const live = useDesk((state) => state.live)
  const open = useMemo(() => openTrades(live), [live])
  const rows = registry.data ?? []
  const paper = rows.filter((strategy) => strategy.state === 'PAPER_TRADING').length

  return (
    <div className="stack st-list" style={{ gap: 16 }}>
      <PageHeader
        title="Strategies"
        subtitle={`${String(paper)} of ${String(rows.length)} in paper trading · open one to read its rules`}
      />
      <ErrorBanner error={registry.error} />
      {registry.isPending ? (
        <Loading />
      ) : rows.length ? (
        <ul className="st-grid" aria-label="Strategies">
          {rows.map((strategy) => {
            const trades = open ? (open.get(strategy.strategyId) ?? 0) : null
            return (
              <li key={strategy.strategyId}>
                <Link
                  className="st-card"
                  data-state={strategy.state}
                  to={`/strategies/${encodeURIComponent(strategy.strategyId)}`}
                  aria-label={`${strategy.name}, ${STATE_LABEL[strategy.state]}: read its rules`}
                >
                  <div className="st-top">
                    <h2 className="st-name">{strategy.name}</h2>
                    <StateChip state={strategy.state} />
                  </div>
                  <dl className="st-facts">
                    <dt>Trades</dt>
                    <dd className="num">
                      {strategy.instruments.join(', ')} · {strategy.timeframe}
                    </dd>
                    <dt>Open trades</dt>
                    <dd className="num">{trades ?? '–'}</dd>
                    <dt>Id</dt>
                    <dd className="num muted">
                      {strategy.strategyId} · v{strategy.version}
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
        !registry.isError && <p className="muted">The backend has no strategy.</p>
      )}
    </div>
  )
}
