import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import type { JournalEntryView } from '@desk/live-stream'
import { IconDownload } from '@desk/ui-kit'
import { ErrorBanner, Kpi, Loading, PageHeader, Panel, Side } from '@desk/ui-kit'
import { dateTime, duration, EXIT_LABEL, money, num, pct, price, rMult, signClass } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { useRegistry } from '../../shared/registry'
import { DriftAlerts, DriftPanel } from './DriftPanel'
import { EMPTY_FILTER, toCsv, useJournalEntries, useJournalStats, type JournalFilter } from './journal'

// normalised exit reasons (design doc 5.3), as the journal stores them
const REASONS = [
  'sl',
  'tp',
  'trailing_sl',
  'trailing_tp',
  'time',
  'signal',
  'session_end',
  'kill_switch',
  'manual',
]

/** Journal v2: every strategy's closed trades (built from fills), filters and per-strategy statistics. */
export function JournalPage() {
  const tz = useUi((s) => s.tz)
  const [params] = useSearchParams()
  const [f, setF] = useState<JournalFilter>(() => ({
    ...EMPTY_FILTER,
    strategyId: params.get('strategyId') ?? '',
  }))
  const [selected, setSelected] = useState<number | null>(null)
  const registry = useRegistry()
  const entries = useJournalEntries(f)
  const stats = useJournalStats(f)

  const rows = useMemo(() => entries.data ?? [], [entries.data])
  const totals = useMemo(() => {
    const s = stats.data ?? []
    const trades = s.reduce((a, r) => a + r.trades, 0)
    const wins = s.reduce((a, r) => a + r.wins, 0)
    return {
      trades,
      winRate: trades ? (100 * wins) / trades : 0,
      pnl: s.reduce((a, r) => a + r.pnl, 0),
      totalR: s.reduce((a, r) => a + r.totalR, 0),
      costs: s.reduce((a, r) => a + r.costs, 0),
    }
  }, [stats.data])
  const detail = rows.find((r) => r.tradeId === selected) ?? null

  const set = <K extends keyof JournalFilter>(k: K, v: JournalFilter[K]) => {
    setF((prev) => ({ ...prev, [k]: v }))
    setSelected(null)
  }

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `journal-${f.strategyId || 'all'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        title="Trade journal"
        subtitle={
          <>
            Every strategy&apos;s closed trades, built from fills. The gold engine&apos;s own journal (with
            notes) is under <Link to="/journal/gold">Gold journal</Link>.
          </>
        }
        actions={
          <button type="button" className="btn2" disabled={!rows.length} onClick={exportCsv}>
            <IconDownload /> Export CSV
          </button>
        }
      />
      <Panel title="Filters">
        <div className="filter-grid">
          <div className="field">
            <label className="lbl" htmlFor="jf-strategy">
              Strategy
            </label>
            <select
              id="jf-strategy"
              className="input"
              value={f.strategyId}
              onChange={(e) => {
                set('strategyId', e.target.value)
              }}
            >
              <option value="">All strategies</option>
              {(registry.data ?? []).map((s) => (
                <option key={s.strategyId} value={s.strategyId}>
                  {s.name} ({s.strategyId})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="jf-mode">
              Mode
            </label>
            <select
              id="jf-mode"
              className="input"
              value={f.mode}
              onChange={(e) => {
                set('mode', e.target.value as JournalFilter['mode'])
              }}
            >
              <option value="">All</option>
              <option value="paper">Paper</option>
              <option value="backtest">Backtest</option>
              <option value="live">Live</option>
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="jf-exit">
              Exit reason
            </label>
            <select
              id="jf-exit"
              className="input"
              value={f.exitReason}
              onChange={(e) => {
                set('exitReason', e.target.value)
              }}
            >
              <option value="">Any</option>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {EXIT_LABEL[r] ?? r}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="lbl" htmlFor="jf-from">
              From (UTC day)
            </label>
            <input
              id="jf-from"
              type="date"
              className="input"
              value={f.from}
              onChange={(e) => {
                set('from', e.target.value)
              }}
            />
          </div>
          <div className="field">
            <label className="lbl" htmlFor="jf-to">
              To (UTC day)
            </label>
            <input
              id="jf-to"
              type="date"
              className="input"
              value={f.to}
              onChange={(e) => {
                set('to', e.target.value)
              }}
            />
          </div>
          <button
            type="button"
            className="btn2"
            onClick={() => {
              setF(EMPTY_FILTER)
              setSelected(null)
            }}
          >
            Clear
          </button>
        </div>
      </Panel>

      <div className="grid-kpi">
        <Kpi label="Trades" value={num(totals.trades, 0)} note={`win rate ${pct(totals.winRate)}`} />
        <Kpi
          label="P&L"
          value={money(totals.pnl, true)}
          tone={signClass(totals.pnl)}
          note="by strategy currency"
        />
        <Kpi label="Total R" value={rMult(totals.totalR)} tone={signClass(totals.totalR)} />
        <Kpi label="Costs" value={money(totals.costs)} />
      </div>

      <DriftAlerts />
      {f.strategyId && <DriftPanel strategyId={f.strategyId} />}

      <Panel title="By strategy" subtitle="Over the filters above. Pick a strategy to see its drift.">
        <ErrorBanner error={stats.error} />
        {stats.isPending ? (
          <Loading />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Strategy</th>
                  <th className="right">Trades</th>
                  <th className="right">Win rate</th>
                  <th className="right">P&L</th>
                  <th className="right">Profit factor</th>
                  <th className="right">Avg R</th>
                  <th className="right">Best / worst</th>
                  <th className="right">Avg MAE / MFE</th>
                  <th className="right">Avg hold</th>
                  <th>Exits</th>
                </tr>
              </thead>
              <tbody>
                {(stats.data ?? []).map((s) => (
                  <tr
                    key={s.strategyId}
                    className="selectable"
                    onClick={() => {
                      set('strategyId', s.strategyId)
                    }}
                  >
                    <td>
                      <Link
                        to={`/strategies/${encodeURIComponent(s.strategyId)}/chart`}
                        onClick={(e) => {
                          e.stopPropagation()
                        }}
                      >
                        {s.strategyId}
                      </Link>
                    </td>
                    <td className="right num">{s.trades}</td>
                    <td className="right num">{pct(s.winRate)}</td>
                    <td className={`right num ${signClass(s.pnl)}`}>{money(s.pnl, true)}</td>
                    <td className="right num">{s.profitFactor === null ? '–' : num(s.profitFactor, 2)}</td>
                    <td className={`right num ${signClass(s.avgR)}`}>{rMult(s.avgR)}</td>
                    <td className="right num">
                      {rMult(s.bestR)} / {rMult(s.worstR)}
                    </td>
                    <td className="right num">
                      {num(s.avgMaeR, 2)} / {num(s.avgMfeR, 2)}
                    </td>
                    <td className="right num">{duration(Math.round(s.avgMinutes))}</td>
                    <td>
                      <span className="row" style={{ gap: 4 }}>
                        {Object.entries(s.exitReasons)
                          .sort((a, b) => b[1] - a[1])
                          .map(([k, n]) => (
                            <span key={k} className="chip">
                              {EXIT_LABEL[k] ?? k} {n}
                            </span>
                          ))}
                      </span>
                    </td>
                  </tr>
                ))}
                {stats.data?.length === 0 && (
                  <tr>
                    <td colSpan={10} className="muted">
                      No trades match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="journal-split">
        <Panel
          title="Trades"
          subtitle={`${String(rows.length)} shown${rows.length === 1000 ? ' (newest 1,000; narrow the filters for more)' : ''}`}
        >
          <ErrorBanner error={entries.error} />
          {entries.isPending ? (
            <Loading height={300} />
          ) : (
            <div className="table-wrap" style={{ maxHeight: 560, overflowY: 'auto' }}>
              <table className="data">
                <thead>
                  <tr>
                    <th>Closed</th>
                    <th>Strategy</th>
                    <th>Side</th>
                    <th>Tag</th>
                    <th>Exit</th>
                    <th className="right">R</th>
                    <th className="right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.tradeId}
                      className="selectable"
                      aria-selected={r.tradeId === selected}
                      onClick={() => {
                        setSelected(r.tradeId)
                      }}
                    >
                      <td className="num">{dateTime(Date.parse(r.exitAt), tz)}</td>
                      <td>{r.strategyId}</td>
                      <td>
                        <Side side={r.side} />
                      </td>
                      <td>{r.tag}</td>
                      <td>{EXIT_LABEL[r.exitReason] ?? r.exitReason}</td>
                      <td className={`right num ${signClass(r.rMultiple)}`}>{rMult(r.rMultiple)}</td>
                      <td className={`right num ${signClass(r.pnl)}`}>{money(r.pnl, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        {detail ? <Detail t={detail} /> : <Panel title="Trade detail">Select a trade.</Panel>}
      </div>
    </div>
  )
}

function Detail({ t }: { t: JournalEntryView }) {
  const tz = useUi((s) => s.tz)
  const held = Math.round((Date.parse(t.exitAt) - Date.parse(t.entryAt)) / 60_000)
  const rows: [string, string][] = [
    ['Strategy', `${t.strategyId}@${String(t.strategyVersion)}`],
    ['Instrument', t.instrumentId],
    ['Mode', t.mode],
    ['Opened', dateTime(Date.parse(t.entryAt), tz)],
    ['Closed', dateTime(Date.parse(t.exitAt), tz)],
    ['Held', duration(held)],
    ['Quantity', num(t.qty, 2)],
    ['Entry', price(t.entryPrice)],
    ['Exit', price(t.exitPrice)],
    ['Worst against (MAE)', `${num(t.maeR, 2)}R`],
    ['Best for (MFE)', `${num(t.mfeR, 2)}R`],
    ['Entry slippage', price(t.slippage)],
    ['Costs', money(t.costs)],
    ['Engine exit reason', t.rawExitReason],
  ]
  return (
    <Panel title="Trade detail">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Side side={t.side} />
        <span className={`num ${signClass(t.pnl)}`} style={{ fontSize: 20, fontWeight: 600 }}>
          {money(t.pnl, true)}
        </span>
      </div>
      <span className="muted">
        <span className={`num ${signClass(t.rMultiple)}`}>{rMult(t.rMultiple)}</span> ·{' '}
        {EXIT_LABEL[t.exitReason] ?? t.exitReason} · {t.tag}
      </span>
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: '12px 0 0' }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt className="muted">{k}</dt>
            <dd className="num" style={{ margin: 0, textAlign: 'right' }}>
              {v}
            </dd>
          </div>
        ))}
      </dl>
      {t.signal && (
        <p className="muted" style={{ marginBottom: 0 }}>
          Signal: {t.signal}
        </p>
      )}
    </Panel>
  )
}
