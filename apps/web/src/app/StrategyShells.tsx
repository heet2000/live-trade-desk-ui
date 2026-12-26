import { Link, NavLink, Outlet, useParams } from 'react-router'

import { Ico } from '@desk/ui-kit'
import { StateChip } from '../features/strategies/StateChip'
import { ENGINE_LABEL, engineOf, useRegistryDetail, type StrategyEngine } from '../shared/registry'
import '../features/strategies/strategy.css'

/** The engine's own live page, as a sub-tab: path, label. */
const ENGINE_TAB: Record<StrategyEngine, [string, string]> = {
  runtime: ['chart', 'Live chart'],
  'gold-petal': ['engine', 'Engine'],
  'xau-replay': ['dashboard', 'Dashboard'],
}

/**
 * One strategy, any engine, view only: Overview (its rules from the backend), the engine's live page,
 * Lifecycle and gates, Backtests. Everything shown comes from the backend.
 */
export function StrategyShell() {
  const { strategyId = '' } = useParams()
  const d = useRegistryDetail(strategyId)
  const engine = d.data ? engineOf(d.data) : 'runtime'
  const base = `/strategies/${encodeURIComponent(strategyId)}`
  const tabs: [string, string, boolean?][] = [
    ['', 'Overview', true],
    ENGINE_TAB[engine],
    ['lifecycle', 'Lifecycle and gates'],
    ['backtests', 'Backtests'],
  ]
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="stack" style={{ gap: 6 }}>
        <Link to="/strategies" className="muted row" style={{ gap: 4, textDecoration: 'none', fontSize: 12 }}>
          <Ico name="left" size={14} /> Strategies
        </Link>
        <div className="row" style={{ gap: 10 }}>
          <h1 className="h1">{d.data?.name ?? strategyId}</h1>
          {d.data && <StateChip state={d.data.state} />}
        </div>
        {d.data && (
          <span className="muted num">
            {d.data.strategyId} · {ENGINE_LABEL[engine]} · {d.data.instruments.join(', ')} ·{' '}
            {d.data.timeframe}
          </span>
        )}
      </div>
      <nav className="subnav" aria-label="Strategy sections">
        {tabs.map(([to, label, end]) => (
          <NavLink key={to} to={to ? `${base}/${to}` : base} end={end}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
