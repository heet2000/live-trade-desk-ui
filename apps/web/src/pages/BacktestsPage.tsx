import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import { IconDownload } from '@desk/ui-kit'
import { Heatmap } from '@desk/charts'
import { SeriesChart } from '@desk/charts'
import { ErrorBanner, Kpi, Loading, PageHeader, Panel, Side } from '@desk/ui-kit'
import { useLive } from '@desk/live-stream'
import {
  keys,
  useBacktest,
  useBacktests,
  useBacktestTrades,
  useStrategies,
  type BacktestOut,
} from '../shared/queries'
import { runSubtitle, strategyName } from './backtestRun'
import { downloadFile } from '@desk/api-client'
import {
  dateTime,
  EXIT_LABEL,
  money,
  num,
  pct,
  price,
  rMult,
  signClass,
  TAG_LABEL,
  TZ_LABEL,
} from '@desk/ui-kit/format'
import { useUi } from '../lib/ui'

type Metrics = Record<string, Record<string, number | string | null | undefined> | undefined>

const PAGE = 25

function Results({ bt }: { bt: BacktestOut }) {
  const { tz, theme } = useUi()
  const [offset, setOffset] = useState(0)
  const trades = useBacktestTrades(bt.id, offset, PAGE, bt.status === 'done')
  const m = (bt.metrics ?? {}) as Metrics
  const o = m.overall ?? {}
  const ins = m.in_sample ?? {}
  const oos = m.out_of_sample ?? {}
  const wfm = m.walk_forward
  const eq = bt.equity as {
    day: string[]
    balance: number[]
    drawdown_pct: number[]
    buy_and_hold: number[]
    split_day: string
  } | null
  const sens = bt.sensitivity as {
    x: string
    y: string
    x_values: number[]
    y_values: number[]
    sharpe: (number | null)[][]
    current: [number, number]
  } | null

  const equity = useMemo(() => (eq ? { days: eq.day, values: eq.balance } : null), [eq])
  const bench = useMemo(() => (eq ? { days: eq.day, values: eq.buy_and_hold } : null), [eq])
  const dd = useMemo(() => (eq ? { days: eq.day, values: eq.drawdown_pct } : null), [eq])
  const n = (v: unknown) => (typeof v === 'number' ? v : null)
  const total = trades.data?.total ?? n(o.trades) ?? 0

  return (
    <>
      <section aria-label="Backtest summary" className="grid-kpi">
        <Kpi
          label="Net return"
          value={pct(n(o.net_return_pct), 1, true)}
          tone={signClass(n(o.net_return_pct))}
          note={`Out of sample ${pct(n(oos.net_return_pct), 1, true)} · CAGR ${pct(n(o.cagr_pct), 1)}`}
        />
        <Kpi
          label="Sharpe · OOS"
          value={num(wfm ? n(wfm.oos_sharpe) : n(oos.sharpe), 2)}
          note={`In sample ${num(n(ins.sharpe), 2)}${wfm ? ` · ${String(wfm.windows)} WF windows` : ''}`}
        />
        <Kpi
          label="Max drawdown"
          value={pct(n(o.max_drawdown_pct), 1)}
          tone="neg"
          note={
            o.recovery_days != null ? `Recovered in ${String(o.recovery_days)} days` : 'Not yet recovered'
          }
        />
        <Kpi label="Profit factor" value={num(n(o.profit_factor), 2)} note="Costs included" />
        <Kpi
          label="Win rate"
          value={pct(n(o.win_rate_pct), 1)}
          note={`Average win ${rMult(n(o.avg_win_r))}`}
        />
        <Kpi label="Trades" value={num(n(o.trades), 0)} note={`≈ ${num(n(o.trades_per_week), 1)} per week`} />
      </section>
      {equity && (
        <Panel
          title="Equity and drawdown"
          subtitle={`In sample until ${eq?.split_day ?? ''}, out of sample after · dashed: buy & hold gold`}
        >
          <SeriesChart
            equity={equity}
            splitDay={eq?.split_day}
            benchmark={bench}
            drawdown={dd}
            tz={tz}
            theme={theme}
            height={380}
            label="Backtest equity curve, buy and hold, and drawdown"
          />
        </Panel>
      )}
      <div className="two-col" style={{ gridTemplateColumns: 'minmax(0, 3fr) minmax(280px, 2fr)' }}>
        {bt.walkforward.length > 0 && (
          <Panel title="Walk-forward windows" subtitle="Parameters chosen on train, measured on test">
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    {['Train', 'Test', 'High / low', 'Return', 'Sharpe', 'Max DD', 'Trades'].map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bt.walkforward.map((w) => (
                    <tr key={w.idx}>
                      <td className="num">
                        {w.train_from.slice(0, 7)} → {w.train_to.slice(0, 7)}
                      </td>
                      <td className="num">
                        {w.test_from.slice(0, 7)} → {w.test_to.slice(0, 7)}
                      </td>
                      <td className="num muted">
                        {Object.values(w.chosen_params)
                          .map((v) => String(v))
                          .join(' / ')}
                      </td>
                      <td className={`num ${signClass(w.test_return)}`}>{pct(w.test_return, 1, true)}</td>
                      <td className="num">{num(w.test_sharpe, 2)}</td>
                      <td className="num neg">{pct(w.test_max_dd, 1)}</td>
                      <td className="num">{w.test_trades}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
        {sens && (
          <Panel
            title="Sensitivity · Sharpe"
            subtitle="Rows: breakout lookback · columns: trailing-low lookback"
          >
            <Heatmap
              x={sens.x}
              y={sens.y}
              xValues={sens.x_values}
              yValues={sens.y_values}
              values={sens.sharpe}
              current={sens.current}
              xLabel="High lookback"
              yLabel="Low lookback"
            />
            <span className="muted">
              Outlined: current settings. A smooth peak means the result is not one lucky value.
            </span>
          </Panel>
        )}
      </div>
      <Panel
        title="Trades"
        subtitle={`${String(offset + 1)}–${String(Math.min(offset + PAGE, total))} of ${String(total)}`}
        actions={
          <>
            <button
              type="button"
              className="btn2"
              disabled={offset === 0}
              onClick={() => {
                setOffset(Math.max(0, offset - PAGE))
              }}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn2"
              disabled={offset + PAGE >= total}
              onClick={() => {
                setOffset(offset + PAGE)
              }}
            >
              Next
            </button>
          </>
        }
      >
        <ErrorBanner error={trades.error} />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                {[
                  '#',
                  `Entry (${TZ_LABEL[tz]})`,
                  'Module',
                  'Side',
                  'Entry',
                  'Exit',
                  'Size (oz)',
                  'R',
                  'PnL',
                  'Exit reason',
                  'Sample',
                ].map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trades.data?.items.map((t) => (
                <tr key={t.id}>
                  <td className="num">{t.seq + 1}</td>
                  <td className="num">{dateTime(t.entry_time, tz)}</td>
                  <td>{TAG_LABEL[t.tag] ?? t.tag}</td>
                  <td>
                    <Side side={t.side} />
                  </td>
                  <td className="num">{price(t.entry_price)}</td>
                  <td className="num">{price(t.exit_price)}</td>
                  <td className="num">{num(t.size_oz, 2)}</td>
                  <td className={`num ${signClass(t.r_multiple)}`}>{rMult(t.r_multiple)}</td>
                  <td className={`num ${signClass(t.pnl)}`}>{money(t.pnl, true)}</td>
                  <td>{EXIT_LABEL[t.exit_reason] ?? t.exit_reason}</td>
                  <td className="muted">{t.in_sample ? 'In' : 'Out'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  )
}

export function BacktestsPage() {
  const [search, setSearch] = useSearchParams()
  const list = useBacktests()
  const selected = search.get('run') ?? list.data?.find((b) => b.status === 'done')?.id ?? null
  const live = useLive((s) => (selected ? s.backtests[selected] : undefined))
  const bt = useBacktest(selected, live)
  const strategies = useStrategies()
  const runKey = bt.data?.strategy_key ?? list.data?.find((b) => b.id === selected)?.strategy_key
  const status = live?.status ?? bt.data?.status
  const running = status === 'queued' || status === 'running'
  const select = (id: string) => {
    setSearch({ run: id })
  }

  // When the stream reports "done", fetch the full result once and refresh the run list.
  const qc = useQueryClient()
  const { refetch } = bt
  useEffect(() => {
    if (live?.status === 'done' || live?.status === 'failed') {
      void refetch()
      void qc.invalidateQueries({ queryKey: keys.backtests })
    }
  }, [live?.status, refetch, qc])

  const exportCsv = () => {
    if (selected)
      void downloadFile(
        `/api/backtests/${selected}/trades.csv`,
        `backtest-${selected.slice(0, 8)}-trades.csv`,
      )
  }
  const period = (bt.data?.metrics as Metrics | null)?.period
  return (
    <>
      <PageHeader
        title="Backtest"
        subtitle={runSubtitle(runKey, strategies.data, period)}
        actions={
          <>
            {(list.data?.length ?? 0) > 0 && (
              <select
                aria-label="Previous runs"
                className="input"
                style={{ width: 360, maxWidth: '100%' }}
                value={selected ?? ''}
                onChange={(e) => {
                  select(e.target.value)
                }}
              >
                {list.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {new Date(b.created_at).toISOString().slice(0, 16).replace('T', ' ')} ·{' '}
                    {strategyName(b.strategy_key, strategies.data)} · {b.status}
                    {b.cached ? ' · cached' : ''}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn2" disabled={bt.data?.status !== 'done'} onClick={exportCsv}>
              <IconDownload />
              Export CSV
            </button>
          </>
        }
      />
      <div className="stack" style={{ minWidth: 0 }}>
        {running && (
          <Panel title="Running">
            <div className="stack" style={{ gap: 8 }} aria-live="polite">
              <div
                className="bar"
                role="progressbar"
                aria-label="Backtest progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((live?.progress ?? bt.data?.progress ?? 0) * 100)}
              >
                <span
                  style={{
                    width: `${String((live?.progress ?? bt.data?.progress ?? 0) * 100)}%`,
                    background: 'var(--accent)',
                  }}
                />
              </div>
              <span className="muted">{live?.message ?? bt.data?.message ?? 'queued'}</span>
            </div>
          </Panel>
        )}
        {status === 'failed' && (
          <div className="error">Backtest failed: {bt.data?.error ?? live?.message}</div>
        )}
        <ErrorBanner error={bt.error ?? list.error} />
        {!selected && !list.isPending && (
          <Panel>
            <span className="muted">
              No backtests yet. Backtests are run by the backend; their results show here.
            </span>
          </Panel>
        )}
        {bt.isPending && selected ? <Loading height={300} /> : null}
        {bt.data?.status === 'done' && <Results key={bt.data.id} bt={bt.data} />}
      </div>
    </>
  )
}
