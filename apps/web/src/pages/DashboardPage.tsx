import { useQuery } from '@tanstack/react-query'
import { memo, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { CandleChart } from '@desk/charts'
import { SeriesChart } from '@desk/charts'
import { ErrorBanner, Kpi, Loading, Panel, Segmented, Side, UsageBar } from '@desk/ui-kit'
import { useLive } from '@desk/live-stream'
import type { Candle, Point } from '@desk/live-stream'
import { keys, type CandlesOut } from '../shared/queries'
import { api } from '@desk/api-client'
import { money, num, pct, price, rMult, signClass, TAG_LABEL, timeOf } from '@desk/ui-kit/format'
import { useUi } from '../lib/ui'

type Tf = '5m' | '15m' | '1h' | '4h' | '1d'
const TFS: { value: Tf; label: string }[] = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1h' },
  { value: '4h', label: '4h' },
  { value: '1d', label: '1D' },
]

const TZ_NAME = { 'America/New_York': 'New York', UTC: 'UTC', 'Asia/Kolkata': 'India' } as const

const Header = memo(function Header() {
  const tz = useUi((s) => s.tz)
  const h = useLive((s) => s.snap?.header)
  const status = useLive((s) => s.health.status)
  if (!h) return null
  const live = status === 'live'
  const engine = h.engine_status === 'running' ? '' : ` · engine ${h.engine_status}`
  return (
    <header className="panel row" style={{ justifyContent: 'space-between', padding: '16px 20px' }}>
      <div className="row" style={{ gap: 24 }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{h.symbol}</h2>
          <span className="muted">Spot gold · 5-minute · {TZ_NAME[tz]} time</span>
        </div>
        <div className="row" style={{ alignItems: 'baseline', gap: 12 }}>
          <span
            className="num"
            style={{ fontSize: 28, fontWeight: 600 }}
            aria-live="off"
            data-testid="last-price"
          >
            {price(h.last_price)}
          </span>
          <span className={`num ${signClass(h.change)}`} style={{ fontSize: 14, fontWeight: 500 }}>
            {num(h.change, 2, true)} ({pct(h.change_pct, 2, true)})
          </span>
        </div>
        <span className="chip">{h.session}</span>
      </div>
      <div className="row">
        <span
          className="chip"
          style={{
            border: `1px solid ${live ? 'var(--ok-border)' : 'var(--border)'}`,
            background: live ? 'var(--ok-bg)' : 'var(--panel-2)',
            color: live ? 'var(--buy-fg)' : 'var(--muted)',
          }}
          data-testid="stream-status"
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: live ? 'var(--pos)' : 'var(--warn)',
            }}
            aria-hidden="true"
          />
          {live ? 'Live · BFF connected' : status === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}
          {engine}
        </span>
        <span className="chip num">Replay {String(h.speed ?? 60)}x</span>
      </div>
    </header>
  )
})

const Kpis = memo(function Kpis() {
  const k = useLive((s) => s.snap?.kpis)
  if (!k) return null
  return (
    <section aria-label="Account summary" className="grid-kpi">
      <Kpi label="Equity" value={money(k.equity)} note="USD · paper account" />
      <Kpi
        label="Day PnL"
        value={money(k.day_pnl, true)}
        tone={signClass(k.day_pnl)}
        note={`${pct(k.day_pnl_pct, 2, true)} today`}
      />
      <Kpi
        label="Open risk"
        value={pct(k.open_risk_pct, 2)}
        note={`${String(k.open_positions ?? 0)} position(s) · stops in place`}
      />
      <Kpi
        label="Win rate · 30 days"
        value={pct(k.win_rate_30d, 1)}
        note={`${String(k.trades_30d ?? 0)} trades`}
      />
      <Kpi
        label="Max drawdown"
        value={pct(k.max_dd_pct, 1)}
        tone={(k.max_dd_pct ?? 0) < 0 ? 'neg' : ''}
        note={`Limit −${num(k.dd_limit_pct, 1)}%`}
      />
      <Kpi
        label="Sharpe · out of sample"
        value={num(k.sharpe_oos, 2)}
        note={
          k.wf_windows ? `Walk-forward, ${String(k.wf_windows)} windows` : 'Run a backtest with walk-forward'
        }
      />
    </section>
  )
})

function ChartPanel() {
  const { tz, theme } = useUi()
  const [tf, setTf] = useState<Tf>('5m')
  const sim = useLive((s) => s.snap?.header.sim_ms ?? null)
  const simBucket = sim ? Math.floor(sim / 3_600_000) * 3_600_000 : null
  const other = useQuery({
    queryKey: keys.candles(tf, simBucket),
    queryFn: () =>
      api<CandlesOut>(
        `/api/market/candles?tf=${tf}&limit=300${simBucket ? `&end_ms=${String(simBucket)}` : ''}`,
      ),
    enabled: tf !== '5m',
  })
  const staticData = useMemo(
    () =>
      tf === '5m' || !other.data
        ? null
        : {
            candles: other.data.candles as unknown as Candle[],
            ema9: other.data.ema9 as unknown as Point[],
            ema15: other.data.ema15 as unknown as Point[],
          },
    [tf, other.data],
  )
  return (
    <Panel
      title={`Price · XAU/USD ${tf}`}
      actions={
        <>
          <span className="row muted" style={{ gap: 12 }}>
            <span>
              <span style={{ color: 'var(--accent)' }}>━</span> EMA 9
            </span>
            <span>
              <span style={{ color: 'var(--blue)' }}>━</span> EMA 15
            </span>
            <span>
              <span style={{ color: 'var(--pos)' }}>▲</span> Signal
            </span>
          </span>
          <Segmented label="Timeframe" options={TFS} value={tf} onChange={setTf} />
        </>
      }
    >
      <ErrorBanner error={other.error} />
      <CandleChart tz={tz} theme={theme} staticData={staticData} />
      {tf !== '5m' && (
        <span className="muted">
          Higher timeframes are read from the database aggregates; live updates are on 5m.
        </span>
      )}
    </Panel>
  )
}

const Signals = memo(function Signals() {
  const tz = useUi((s) => s.tz)
  const rows = useLive((s) => s.snap?.signals)
  return (
    <Panel title="Signals" subtitle="Closed candles only">
      <div className="stack" style={{ gap: 0 }}>
        {rows?.length ? (
          rows.slice(0, 8).map((s) => (
            <div
              key={String(s.id)}
              className="row"
              style={{ padding: '10px 0', borderBottom: '1px solid var(--border-soft)', flexWrap: 'nowrap' }}
            >
              <span className="num muted" style={{ width: 44 }}>
                {timeOf(s.time_ms, tz)}
              </span>
              {s.side === 0 ? (
                <span className="chip">NONE</span>
              ) : s.side > 0 ? (
                <span className="buy">BUY</span>
              ) : (
                <span className="sell">SELL</span>
              )}
              <div className="stack" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                <span className="num">{price(s.price)}</span>
                <span
                  className="muted"
                  style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={s.reason}
                >
                  {TAG_LABEL[s.tag] ?? s.tag} · {s.reason}
                </span>
              </div>
              <span className="chip">{s.status}</span>
            </div>
          ))
        ) : (
          <span className="muted">
            No signals yet. Module A places orders at the Tokyo and New York opens.
          </span>
        )}
      </div>
    </Panel>
  )
})

const StreamHealth = memo(function StreamHealth() {
  const h = useLive(
    useShallow((s) => ({
      snapshotMs: s.health.snapshotMs,
      latency: s.health.latencyP95,
      rate: s.health.updatesPerSec,
      seq: s.health.seq,
      gaps: s.health.gaps,
      codec: s.health.codec,
      kbps: s.health.bytesPerSec / 1024,
    })),
  )
  const target = useLive((s) => s.snap?.stream.rate_hz ?? 6)
  const ok = (h.snapshotMs ?? 0) < 100 && (h.latency ?? 0) < 250
  const cell = (label: string, value: string, note: string, good: boolean, raw?: number | null) => (
    <div className="stack" style={{ gap: 4 }}>
      <span className="muted">{label}</span>
      <span
        className={`num ${good ? '' : 'neg'}`}
        style={{ fontSize: 18, fontWeight: 600 }}
        data-testid={`health-${label.toLowerCase().replace(/ /g, '-')}`}
        data-value={raw ?? undefined}
      >
        {value}
      </span>
      <span className="muted">{note}</span>
    </div>
  )
  return (
    <Panel
      title="Stream health · BFF"
      actions={<span className="chip">{ok ? 'Within targets' : 'Above target'}</span>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
        {cell(
          'Snapshot load',
          h.snapshotMs == null ? '–' : `${h.snapshotMs.toFixed(0)} ms`,
          'Target < 100 ms',
          (h.snapshotMs ?? 0) < 100,
          h.snapshotMs,
        )}
        {cell(
          'Tick to screen',
          h.latency == null ? '–' : `${h.latency.toFixed(0)} ms`,
          'p95 · target < 250 ms',
          (h.latency ?? 0) < 250,
          h.latency,
        )}
        {cell(
          'Update rate',
          `${h.rate.toFixed(1)} / sec`,
          `Conflated deltas · max ${String(target)}/s`,
          true,
        )}
        {cell(
          'Sequence',
          `#${h.seq.toLocaleString('en-US')}`,
          `${h.gaps ? `${String(h.gaps)} gap(s) resynced` : 'No gaps'} · ${h.codec === 'msgpack' ? 'MessagePack' : 'JSON'} · ${h.kbps.toFixed(1)} KB/s`,
          true,
        )}
      </div>
    </Panel>
  )
})

const Positions = memo(function Positions() {
  const tz = useUi((s) => s.tz)
  const rows = useLive((s) => s.snap?.positions)
  const closed = useLive((s) => s.snap?.closed_today)
  return (
    <Panel
      title="Positions"
      actions={
        <span className="muted">
          Closed today: {closed?.count ?? 0} trades ·{' '}
          <span className={`num ${signClass(closed?.pnl)}`}>{money(closed?.pnl ?? 0, true)}</span>
        </span>
      }
    >
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {[
                'Symbol',
                'Module',
                'Side',
                'Size (oz)',
                'Entry',
                'Stop',
                'Target',
                'Last',
                'Unrealised',
                'R',
                'Opened',
              ].map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows?.length ? (
              rows.map((p) => (
                <tr key={String(p.id)}>
                  <td>{p.symbol}</td>
                  <td>{TAG_LABEL[p.tag] ?? p.tag}</td>
                  <td>
                    <Side side={p.side} />
                  </td>
                  <td className="num">{num(p.size_oz, 2)}</td>
                  <td className="num">{price(p.entry)}</td>
                  <td className="num">{price(p.stop)}</td>
                  <td className="num">{price(p.target)}</td>
                  <td className="num">{price(p.last)}</td>
                  <td className={`num ${signClass(p.unrealised)}`}>{money(p.unrealised, true)}</td>
                  <td className={`num ${signClass(p.r)}`}>{rMult(p.r)}</td>
                  <td className="num">{timeOf(p.opened_ms, tz)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={11} className="muted">
                  No open positions.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  )
})

const EquityAndRisk = memo(function EquityAndRisk() {
  const { tz, theme } = useUi()
  const eq = useLive((s) => s.snap?.equity_30d)
  const risk = useLive((s) => s.snap?.risk)
  const series = useMemo(
    () => (eq?.length ? { days: eq.map((p) => p[0]), values: eq.map((p) => p[1]) } : null),
    [eq],
  )
  const first = eq?.[0]?.[1]
  const last = eq?.[eq.length - 1]?.[1]
  const change = first && last ? (last / first - 1) * 100 : null
  return (
    <>
      <Panel
        title="Equity · 30 days"
        actions={<span className={`num ${signClass(change)}`}>{pct(change, 2, true)}</span>}
      >
        {series ? (
          <SeriesChart
            equity={series}
            tz={tz}
            theme={theme}
            height={140}
            compact
            label="Equity over the last 30 days"
          />
        ) : (
          <span className="muted">No closed paper trades in the last 30 days.</span>
        )}
      </Panel>
      {risk && (
        <Panel title="Risk limits">
          <div className="stack" style={{ gap: 12 }}>
            <UsageBar
              label="Daily loss used"
              used={risk.daily_loss_used_pct ?? 0}
              limit={risk.daily_loss_limit_pct}
              text={`${pct(risk.daily_loss_used_pct, 1)} of ${pct(risk.daily_loss_limit_pct, 1)}`}
            />
            <UsageBar
              label="Trades today"
              used={risk.trades_today}
              limit={risk.max_trades_per_day}
              text={`${String(risk.trades_today)} of ${String(risk.max_trades_per_day)}`}
            />
            <UsageBar
              label="Drawdown from peak"
              used={Math.abs(risk.drawdown_pct ?? 0)}
              limit={risk.drawdown_halt_pct}
              text={`${pct(Math.abs(risk.drawdown_pct ?? 0), 1)} of ${pct(risk.drawdown_halt_pct, 1)}`}
            />
          </div>
        </Panel>
      )}
    </>
  )
})

export function DashboardPage() {
  const setHealth = useLive((s) => s.setHealth)
  const setSnapshot = useLive((s) => s.setSnapshot)
  const hasSnap = useLive((s) => s.snap !== null)
  const account = useLive((s) => s.snap?.account)

  // First paint from one REST call; the WebSocket snapshot replaces it moments later.
  const first = useQuery({
    queryKey: ['dashboard-snapshot'],
    queryFn: async () => {
      const started = performance.now()
      const snap = await api<import('@desk/live-stream').Snapshot>('/api/bff/dashboard')
      setHealth({ snapshotMs: performance.now() - started })
      if (!useLive.getState().snap) setSnapshot(snap)
      return snap
    },
    staleTime: Infinity,
  })

  return (
    <>
      {first.isError && <ErrorBanner error={first.error} />}
      {!hasSnap ? (
        <div className="stack">
          <Loading height={80} />
          <Loading height={110} />
          <Loading height={380} />
        </div>
      ) : (
        <>
          <Header />
          {account?.status && account.status !== 'running' && (
            <div className="error" role="status">
              Strategy {account.status}
              {account.paused_reason ? `: ${account.paused_reason}` : ''}. Resume it on the Risk limits page.
            </div>
          )}
          <Kpis />
          <div className="dash-grid">
            <div className="stack" style={{ minWidth: 0 }}>
              <ChartPanel />
              <Positions />
            </div>
            <div className="stack" style={{ minWidth: 0 }}>
              <Signals />
              <StreamHealth />
              <EquityAndRisk />
            </div>
          </div>
        </>
      )}
    </>
  )
}
