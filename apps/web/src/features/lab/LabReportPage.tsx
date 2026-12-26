import { Link, useParams } from 'react-router'

import { Heatmap, SeriesChart } from '@desk/charts'
import { ErrorBanner, Kpi, Loading, PageHeader, Panel, Side, UsageBar } from '@desk/ui-kit'
import { dateTime, EXIT_LABEL, money, num, pct, price, rMult, signClass, TZ_LABEL } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import {
  kpiValues,
  monthlyTable,
  pdfUrl,
  useReport,
  useSuggestions,
  useTrades,
  type BacktestReport,
  type LabEquity,
  type LabMetrics,
  type LabRobustness,
  type LabSensitivity,
  type PartMetrics,
  type SuggestionItem,
  type SuggestionPart,
} from './lab'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function LabReportPage() {
  const { strategyId = '', backtestId = '' } = useParams()
  const report = useReport(strategyId, backtestId)
  if (report.isPending) return <Loading height={400} />
  if (report.isError) return <ErrorBanner error={report.error} />
  return <Report r={report.data} />
}

function Report({ r }: { r: BacktestReport }) {
  const { tz, theme } = useUi()
  const done = r.status === 'done'
  const m = r.metrics as LabMetrics | null
  const eq = r.equity as LabEquity | null
  const rb = (r.robustness ?? {}) as LabRobustness
  const sens = r.sensitivity as LabSensitivity | null
  const runs = `/strategies/${encodeURIComponent(r.strategyId)}/backtests`

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        level={2}
        title={`Backtest report · ${r.strategyName}`}
        subtitle={
          <>
            {r.strategyId}@{r.strategyVersion} · {r.instrumentId} · {m?.period.from ?? r.period?.from ?? '…'}{' '}
            → {m?.period.to ?? r.period?.to ?? '…'} · <Link to={runs}>Saved runs</Link>
            {r.note ? ` · ${r.note}` : ''}
          </>
        }
        actions={
          done ? (
            <a className="btn2" href={pdfUrl(r.strategyId, r.backtestId)} download>
              Export PDF
            </a>
          ) : undefined
        }
      />
      {!done && (
        <Panel title={r.status === 'failed' ? 'The run failed' : 'Running'}>
          {r.status === 'failed' ? (
            <div className="error" role="alert">
              {r.error ?? r.message}
            </div>
          ) : (
            <UsageBar
              label={r.message || r.status}
              used={r.progress}
              limit={1}
              text={pct(r.progress * 100, 0)}
            />
          )}
        </Panel>
      )}
      {done && m && (
        <>
          <section className="grid-kpi lab-kpis" aria-label="Key numbers">
            {kpiValues(m.overall).map(([label, value, tone]) => (
              <Kpi key={label} label={label} value={value} tone={tone} />
            ))}
          </section>
          {eq && (
            <Panel
              title="Equity and drawdown"
              subtitle={`In-sample until ${eq.split_day}, out-of-sample after · dashed: buy and hold`}
            >
              <SeriesChart
                equity={{ days: eq.day, values: eq.balance }}
                splitDay={eq.split_day}
                benchmark={{ days: eq.day, values: eq.buy_and_hold }}
                drawdown={{ days: eq.day, values: eq.drawdown_pct }}
                tz={tz}
                theme={theme}
                height={360}
                label="Equity curve, buy and hold, and drawdown"
              />
            </Panel>
          )}
          <div className="lab-2col">
            <SplitPanel m={m} />
            <ExitsPanel m={m} />
          </div>
          <MonthlyPanel monthly={m.monthly} />
          <Robustness rb={rb} sens={sens} />
          <SuggestionsPanel r={r} />
          <TradesPanel r={r} />
        </>
      )}
    </div>
  )
}

function SplitPanel({ m }: { m: LabMetrics }) {
  const rows: [string, PartMetrics][] = [
    [`In-sample (until ${m.in_sample.until ?? '–'})`, m.in_sample],
    [`Out-of-sample (from ${m.out_of_sample.from ?? '–'})`, m.out_of_sample],
  ]
  return (
    <Panel title="In-sample and out-of-sample" subtitle="A big drop out of sample is a warning sign.">
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th />
              <th className="right">Return</th>
              <th className="right">Sharpe</th>
              <th className="right">Max DD</th>
              <th className="right">Trades</th>
              <th className="right">Win rate</th>
              <th className="right">PF</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, p]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className={`right num ${signClass(p.net_return_pct)}`}>
                  {pct(p.net_return_pct, 1, true)}
                </td>
                <td className="right num">{num(p.sharpe, 2)}</td>
                <td className="right num neg">{pct(p.max_drawdown_pct, 1)}</td>
                <td className="right num">{num(p.trades, 0)}</td>
                <td className="right num">{pct(p.win_rate_pct, 1)}</td>
                <td className="right num">{num(p.profit_factor, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function ExitsPanel({ m }: { m: LabMetrics }) {
  const rows = Object.entries(m.exits).flatMap(([mod, reasons]) =>
    Object.entries(reasons).map(([reason, e]) => ({ mod, reason, ...e })),
  )
  return (
    <Panel title="Exits" subtitle="By module and exit reason">
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Module</th>
              <th>Reason</th>
              <th className="right">Trades</th>
              <th className="right">P&L</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={`${e.mod}-${e.reason}`}>
                <td>{e.mod}</td>
                <td>{EXIT_LABEL[e.reason] ?? e.reason}</td>
                <td className="right num">{e.trades}</td>
                <td className={`right num ${signClass(e.pnl)}`}>{money(e.pnl, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function MonthlyPanel({ monthly }: { monthly: Record<string, number> }) {
  const rows = monthlyTable(monthly)
  const cell = (v: number | null) => {
    if (v === null) return { background: 'transparent' }
    const a = Math.min(1, Math.abs(v) / 8)
    return {
      background: `color-mix(in srgb, ${v >= 0 ? 'var(--pos)' : 'var(--neg)'} ${String(Math.round(10 + a * 55))}%, var(--panel-2))`,
    }
  }
  return (
    <Panel title="Monthly returns" subtitle="% of the balance at the start of each month">
      <div className="table-wrap">
        <table className="data lab-months" aria-label="Monthly returns heatmap">
          <thead>
            <tr>
              <th>Year</th>
              {MONTHS.map((mo) => (
                <th key={mo} className="right">
                  {mo}
                </th>
              ))}
              <th className="right">Year</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year}>
                <td className="num">{row.year}</td>
                {row.months.map((v, i) => (
                  <td key={MONTHS[i]} className="right num" style={cell(v)}>
                    {v === null ? '' : pct(v, 1, true)}
                  </td>
                ))}
                <td className={`right num ${signClass(row.total)}`}>{pct(row.total, 1, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function Robustness({ rb, sens }: { rb: LabRobustness; sens: LabSensitivity | null }) {
  const scan = rb.timeframe_scan
  const wf = rb.walk_forward
  const mc = rb.monte_carlo
  return (
    <>
      <div className="lab-2col">
        <Panel
          title="Timeframe scan"
          subtitle={
            scan?.supported && scan.rows.length
              ? `In-sample only (until ${scan.in_sample_until ?? '–'}): picking a timeframe here cannot see the out-of-sample result.`
              : undefined
          }
        >
          {scan?.rows.length ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Timeframe</th>
                    <th className="right">Trades</th>
                    <th className="right">Return</th>
                    <th className="right">Sharpe</th>
                    <th className="right">Max DD</th>
                    <th className="right">PF</th>
                  </tr>
                </thead>
                <tbody>
                  {scan.rows.map((row) => (
                    <tr key={row.timeframe} aria-selected={row.current}>
                      <td>
                        {row.timeframe}
                        {row.current ? ' (current)' : ''}
                      </td>
                      <td className="right num">{row.trades}</td>
                      <td className={`right num ${signClass(row.net_return_pct)}`}>
                        {pct(row.net_return_pct, 1, true)}
                      </td>
                      <td className="right num">{num(row.sharpe, 2)}</td>
                      <td className="right num neg">{pct(row.max_drawdown_pct, 1)}</td>
                      <td className="right num">{num(row.profit_factor, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <span className="muted">{scan?.reason ?? 'Not run.'}</span>
          )}
        </Panel>
        <Panel
          title="Sensitivity · Sharpe"
          subtitle={sens ? `Rows: ${sens.x} · columns: ${sens.y} · outlined: current setting` : undefined}
        >
          {sens ? (
            <Heatmap
              x={sens.x}
              y={sens.y}
              xValues={sens.x_values}
              yValues={sens.y_values}
              values={sens.sharpe}
              current={sens.current}
              xLabel={sens.x}
              yLabel={sens.y}
            />
          ) : (
            <span className="muted">Not run.</span>
          )}
        </Panel>
      </div>
      <Panel
        title="Walk-forward"
        subtitle={
          wf?.windows.length
            ? `${String(wf.summary.windows)} windows · out-of-sample Sharpe ${num(wf.summary.oos_sharpe, 2)} · return ${pct(wf.summary.oos_return_pct, 1, true)} · ${String(wf.summary.positive_windows ?? 0)} positive${wf.summary.optimized ? ' · parameters chosen per window' : ''}`
            : undefined
        }
      >
        {wf?.windows.length ? (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Train</th>
                  <th>Test</th>
                  <th>Chosen</th>
                  <th className="right">Train Sharpe</th>
                  <th className="right">Test return</th>
                  <th className="right">Test Sharpe</th>
                  <th className="right">Test max DD</th>
                  <th className="right">Trades</th>
                </tr>
              </thead>
              <tbody>
                {wf.windows.map((w) => (
                  <tr key={w.idx}>
                    <td className="num">
                      {w.train_from} → {w.train_to}
                    </td>
                    <td className="num">
                      {w.test_from} → {w.test_to}
                    </td>
                    <td className="muted">
                      {Object.entries(w.chosen_params)
                        .map(([k, v]) => `${k}=${String(v)}`)
                        .join(', ') || 'current'}
                    </td>
                    <td className="right num">{num(w.train_sharpe, 2)}</td>
                    <td className={`right num ${signClass(w.test_return_pct)}`}>
                      {pct(w.test_return_pct, 1, true)}
                    </td>
                    <td className="right num">{num(w.test_sharpe, 2)}</td>
                    <td className="right num neg">{pct(w.test_max_dd_pct, 1)}</td>
                    <td className="right num">{w.test_trades}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="muted">Not run.</span>
        )}
      </Panel>
      <Panel
        title="Monte Carlo"
        subtitle={
          mc?.runs
            ? `${String(mc.runs)} runs of ${String(mc.trades)} trades: trades resampled and reordered. Chance of a loss ${pct(mc.prob_loss_pct, 1)}.`
            : undefined
        }
      >
        {mc?.runs && mc.final_return_pct && mc.max_drawdown_pct ? (
          <div className="lab-2col">
            <div className="table-wrap">
              <table className="data" aria-label="Monte Carlo percentiles">
                <thead>
                  <tr>
                    <th />
                    {['5%', '25%', '50%', '75%', '95%'].map((q) => (
                      <th key={q} className="right">
                        {q}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Final return</td>
                    {[5, 25, 50, 75, 95].map((q) => {
                      const v = mc.final_return_pct?.[`p${String(q)}`]
                      return (
                        <td key={q} className={`right num ${signClass(v)}`}>
                          {pct(v, 1, true)}
                        </td>
                      )
                    })}
                  </tr>
                  <tr>
                    <td>Max drawdown</td>
                    {[5, 25, 50, 75, 95].map((q) => (
                      <td key={q} className="right num neg">
                        {pct(mc.max_drawdown_pct?.[`p${String(q)}`], 1)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
              <p className="muted">
                Chance the drawdown is worse than{' '}
                {Object.entries(mc.prob_dd_worse_pct ?? {})
                  .map(([k, v]) => `${k}%: ${pct(v, 1)}`)
                  .join(' · ')}
              </p>
            </div>
            {mc.histogram && <Histogram edges={mc.histogram.edges} counts={mc.histogram.counts} />}
          </div>
        ) : (
          <span className="muted">{mc?.reason ?? 'Not run.'}</span>
        )}
      </Panel>
    </>
  )
}

function Histogram({ edges, counts }: { edges: number[]; counts: number[] }) {
  const max = Math.max(1, ...counts)
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="lab-hist" role="img" aria-label="Distribution of final returns">
        {counts.map((c, i) => (
          <span
            key={String(edges[i])}
            title={`${pct(edges[i], 0, true)} to ${pct(edges[i + 1], 0, true)}: ${String(c)} runs`}
            style={{
              height: `${String((c / max) * 100)}%`,
              background: (edges[i + 1] ?? 0) <= 0 ? 'var(--neg)' : 'var(--accent)',
            }}
          />
        ))}
      </div>
      <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 12 }}>
        <span>{pct(edges[0], 0, true)}</span>
        <span>final return of each run</span>
        <span>{pct(edges[edges.length - 1], 0, true)}</span>
      </div>
    </div>
  )
}

const LABEL_TONE: Record<string, string> = {
  'better out of sample': 'pos',
  'likely overfit': 'warn',
  'no improvement': '',
}

function SuggestionsPanel({ r }: { r: BacktestReport }) {
  const sg = useSuggestions(r.strategyId, r.backtestId)
  const data = sg.data
  const items = (data?.items ?? []) as unknown as SuggestionItem[]
  const base = data?.baseline as
    { in_sample: SuggestionPart; out_of_sample: SuggestionPart } | null | undefined
  const busy = data?.status === 'queued' || data?.status === 'running'

  return (
    <Panel
      title="Suggestions"
      subtitle="Claude (with your key in Settings → AI) sees only the in-sample results; without a key the sensitivity grid's best in-sample points are tried. Every change is re-tested out of sample. Suggestions are made by the backend; nothing changes in the strategy."
    >
      <ErrorBanner error={sg.error} />
      {!data && !sg.isPending && <span className="muted">No suggestions for this run.</span>}
      {busy && <span className="muted">Finding and re-testing suggestions…</span>}
      {data?.status === 'failed' && (
        <div className="error" role="alert">
          {data.error}
        </div>
      )}
      {data?.status === 'done' && (
        <div className="table-wrap">
          <table className="data" aria-label="Suggested changes">
            <thead>
              <tr>
                <th>Change</th>
                <th>Why</th>
                <th className="right">IS Sharpe</th>
                <th className="right">OOS Sharpe</th>
                <th className="right">OOS return</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {base && (
                <tr>
                  <td className="muted">Current parameters</td>
                  <td className="muted">source: {data.source}</td>
                  <td className="right num">{num(base.in_sample.sharpe, 2)}</td>
                  <td className="right num">{num(base.out_of_sample.sharpe, 2)}</td>
                  <td className={`right num ${signClass(base.out_of_sample.net_return_pct)}`}>
                    {pct(base.out_of_sample.net_return_pct, 1, true)}
                  </td>
                  <td />
                </tr>
              )}
              {items.map((it) => (
                <tr key={JSON.stringify(it.changes)}>
                  <td className="num">
                    {Object.entries(it.changes)
                      .map(([k, v]) => `${k} ${String(it.from?.[k] ?? '?')} → ${String(v)}`)
                      .join(', ')}
                  </td>
                  <td className="muted">{it.error ?? it.why}</td>
                  <td className="right num">{num(it.in_sample?.sharpe, 2)}</td>
                  <td className="right num">{num(it.out_of_sample?.sharpe, 2)}</td>
                  <td className={`right num ${signClass(it.out_of_sample?.net_return_pct)}`}>
                    {pct(it.out_of_sample?.net_return_pct, 1, true)}
                  </td>
                  <td>
                    {it.label && <span className={`chip ${LABEL_TONE[it.label] ?? ''}`}>{it.label}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function TradesPanel({ r }: { r: BacktestReport }) {
  const tz = useUi((s) => s.tz)
  const trades = useTrades(r.strategyId, r.backtestId, true)
  const rows = trades.data?.pages.flatMap((p) => p.items) ?? []
  return (
    <Panel title="Trades" subtitle={`${String(rows.length)} of ${String(r.tradeCount)} shown`}>
      <ErrorBanner error={trades.error} />
      <div className="table-wrap" style={{ maxHeight: 520, overflowY: 'auto' }}>
        <table className="data">
          <thead>
            <tr>
              <th>#</th>
              <th>Entry ({TZ_LABEL[tz]})</th>
              <th>Tag</th>
              <th>Side</th>
              <th className="right">Entry</th>
              <th className="right">Exit</th>
              <th className="right">Size</th>
              <th className="right">R</th>
              <th className="right">P&L</th>
              <th>Exit reason</th>
              <th>Sample</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.seq}>
                <td className="num">{t.seq + 1}</td>
                <td className="num">{dateTime(Date.parse(t.entryAt), tz)}</td>
                <td>{t.tag}</td>
                <td>
                  <Side side={t.side} />
                </td>
                <td className="right num">{price(t.entryPrice)}</td>
                <td className="right num">{price(t.exitPrice)}</td>
                <td className="right num">{num(t.size, 2)}</td>
                <td className={`right num ${signClass(t.rMultiple)}`}>{rMult(t.rMultiple)}</td>
                <td className={`right num ${signClass(t.pnl)}`}>{money(t.pnl, true)}</td>
                <td>{EXIT_LABEL[t.exitReason] ?? t.exitReason}</td>
                <td className="muted">{t.inSample ? 'In' : 'Out'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {trades.hasNextPage && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 8 }}>
          <button
            type="button"
            className="btn2"
            disabled={trades.isFetchingNextPage}
            onClick={() => void trades.fetchNextPage()}
          >
            Load more
          </button>
        </div>
      )}
    </Panel>
  )
}
