import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { SeriesChart } from '@desk/charts'
import { ErrorBanner, Kpi, Loading, PageHeader, Panel, Segmented, UsageBar } from '@desk/ui-kit'
import { dateTime, num, pct, price, rMult, signClass } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import {
  EXIT_REASON_LABEL,
  goldPetalEventsOptions,
  goldPetalPerformanceOptions,
  goldPetalTradesOptions,
  inr,
  istMs,
  ruleName,
  STATE_LABEL,
  useGoldPetalLive,
  type GoldPetalCheckpoint,
  type GoldPetalMorningRange,
  type GoldPetalPosition,
  type GoldPetalSnapshot,
  type GoldPetalStrategyResult,
  type GoldPetalTrend,
} from './goldPetal'

/** Gold Petal paper trading (Plan B): results first, then live P&L every second, today's Trend Trade, MRB
 * morning range and HAB checkpoints, trades and activity. */
export function GoldPetalPage() {
  const { snapshot, socket } = useGoldPetalLive()

  return (
    <div className="stack" style={{ gap: 16 }}>
      <PageHeader
        level={2}
        title="Gold Petal · paper trading"
        subtitle={
          <>
            Plan B: HAB + MRB + Trend Trade, on MCX Gold Petal (1 g) · paper money only, no real orders ·
            decided on FYERS 1-minute candles, so it matches a backtest exactly
          </>
        }
        actions={snapshot && <Controls snapshot={snapshot} socket={socket} />}
      />
      <Performance />
      {snapshot ? <Live snapshot={snapshot} /> : <Loading height={240} />}
      <ClosedTrades />
      <Activity />
    </div>
  )
}

function Controls({ snapshot, socket }: { snapshot: GoldPetalSnapshot; socket: string }) {
  const { state, paused } = snapshot.status
  const good = state === 'live' || state === 'market_closed'
  return (
    <>
      <span
        className="chip"
        data-testid="feed-state"
        style={{
          border: `1px solid ${good ? 'var(--ok-border)' : 'var(--warn)'}`,
          color: good ? 'var(--buy-fg)' : 'var(--warn)',
        }}
        title={socket === 'open' ? 'Updating every second' : 'Reconnecting to the engine'}
      >
        {STATE_LABEL[state]}
        {socket !== 'open' && ' · reconnecting'}
      </span>
      {paused && <span className="chip">Paused</span>}
    </>
  )
}

function Live({ snapshot }: { snapshot: GoldPetalSnapshot }) {
  const { status, account, today, instrument, positions } = snapshot
  return (
    <>
      <StatusBanner snapshot={snapshot} />
      {account && (
        <section aria-label="Paper account" className="grid-kpi">
          <Kpi
            label="Equity"
            value={inr(account.equity)}
            note={`Started with ${inr(account.capital, false, 0)}${account.startedOn ? ` on ${account.startedOn}` : ''}`}
          />
          <Kpi
            label="Open P&L · live"
            value={<span data-testid="open-pnl">{inr(account.openPnl, true)}</span>}
            tone={signClass(account.openPnl)}
            note={`${String(account.openTrades)} open trade(s) · ${instrument?.priceIsLive ? 'live price' : 'last candle'}`}
          />
          <Kpi
            label="Booked today"
            value={inr(account.todayRealizedPnl, true)}
            tone={signClass(account.todayRealizedPnl)}
            note={`All time ${inr(account.realizedPnl, true)}`}
          />
          <div className="panel" style={{ padding: 16 }}>
            <UsageBar
              label="Margin used"
              used={account.marginUsed}
              limit={account.marginLimit}
              text={`${inr(account.marginUsed, false, 0)} of ${inr(account.marginLimit, false, 0)} (60% of cash)`}
            />
          </div>
        </section>
      )}
      <Positions positions={positions} />
      {today && (
        <Panel
          title={`Today · ${today.day}`}
          subtitle={
            <>
              {instrument?.contract} · expires {instrument?.expiry ?? '–'} · price {price(instrument?.price)}{' '}
              · times are India time (IST)
            </>
          }
        >
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <span className="chip" data-testid="day-type">
              {today.canTrade ? 'Trading day' : 'Last 5 days of the contract: no new trades'}
            </span>
            <span className="chip">ATR14 {num(today.atr, 1)}</span>
            <span className="chip">ATR20 {num(today.atr20, 1)}</span>
            <span className="chip">HAB 1R = SL = 1 × ATR14 = {num(today.oneR, 1)}</span>
            <span className="chip">{today.daysLeft} trading days left in the contract</span>
            <span className="chip">
              First candle {today.firstCandle ?? '–'} · last HAB signal close {today.lastSignalClose} · close{' '}
              {today.close}
            </span>
            {status.paused && <span className="chip">Paused: new entries are skipped</span>}
          </div>
          <TrendTrade trend={today.trend} />
          <MorningRange mrb={today.mrb} />
          <h3 style={{ margin: '16px 0 8px' }}>HAB · checkpoints</h3>
          <Checkpoints rows={today.checkpoints} />
        </Panel>
      )}
    </>
  )
}

function StatusBanner({ snapshot }: { snapshot: GoldPetalSnapshot }) {
  const { status } = snapshot
  if (status.state === 'live' && status.warnings.length === 0) return null
  const loginLink = status.state === 'login_needed'
  return (
    <div
      role="status"
      className="panel"
      style={{ padding: 12, borderColor: status.state === 'live' ? undefined : 'var(--warn)' }}
    >
      <div>
        <strong>{STATE_LABEL[status.state]}:</strong> {status.message}
        {loginLink && (
          <>
            {' '}
            <Link to="/settings">Open Settings</Link>
          </>
        )}
      </div>
      {status.warnings.map((w) => (
        <div key={w} className="muted">
          {w}
        </div>
      ))}
    </div>
  )
}

function Positions({ positions }: { positions: GoldPetalPosition[] }) {
  const { tz } = useUi()
  return (
    <Panel title="Open trades" subtitle="P&L updates every second from the FYERS live price">
      {positions.length === 0 ? (
        <p className="muted">No open trades.</p>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                {[
                  'Strategy',
                  'Side',
                  'Grams',
                  'Entry',
                  'Price',
                  'Stop / target',
                  'Open P&L',
                  'R',
                  'If closed now',
                  'To stop',
                  'Day',
                  'Opened',
                ].map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.id} data-testid="position-row">
                  <td>{ruleName(p)}</td>
                  <td>
                    <span className={p.side === 'BUY' ? 'buy' : 'sell'}>{p.side}</span>
                  </td>
                  <td className="num">{p.grams}</td>
                  <td className="num">{price(p.entryPrice)}</td>
                  <td className="num">{price(p.price)}</td>
                  <td className="num">
                    {price(p.stop)}
                    <div className="muted">
                      {p.stopKind}
                      {p.trailStep != null &&
                        ` · +${num(p.trailStep, 1)}R reached, ${rMult(p.lockedR)} locked`}
                    </div>
                    {p.target != null && <div className="muted">target {price(p.target)}</div>}
                  </td>
                  <td className={`num ${signClass(p.openPnl)}`}>{inr(p.openPnl, true)}</td>
                  <td className={`num ${signClass(p.openR)}`}>{rMult(p.openR)}</td>
                  <td className={`num ${signClass(p.pnlIfClosed)}`}>{inr(p.pnlIfClosed, true)}</td>
                  <td className="num">
                    {num(p.distanceToStop, 1)}
                    {p.stopTouched && (
                      <div className="neg" title="The exit is booked when this minute's FYERS candle arrives">
                        stop touched
                      </div>
                    )}
                  </td>
                  <td className="num">
                    {p.maxDays == null ? p.daysHeld : `${String(p.daysHeld)} of ${String(p.maxDays)}`}
                  </td>
                  <td>{dateTime(istMs(p.openedAt), tz)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function TrendTrade({ trend }: { trend: GoldPetalTrend }) {
  return (
    <section aria-label="Trend Trade" style={{ marginBottom: 16 }}>
      <h3 style={{ margin: '0 0 8px' }}>Trend Trade · 20-day average</h3>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="chip" data-testid="trend-state">
          {trend.state}
        </span>
        <span className="chip">
          Last close {price(trend.lastClose)} {trend.signal ? 'above' : 'at or below'} the average{' '}
          {price(trend.average20)}
        </span>
        {trend.stop != null && <span className="chip">SL {price(trend.stop)} (2 × ATR20)</span>}
        <span className="chip">BUY at 09:00 when above · sells at the open after a close at or below it</span>
      </div>
    </section>
  )
}

function MorningRange({ mrb }: { mrb: GoldPetalMorningRange }) {
  return (
    <section aria-label="Morning range breakout">
      <h3 style={{ margin: '0 0 8px' }}>
        MRB · {mrb.rangeStart}–{mrb.rangeEnd} range
      </h3>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="chip" data-testid="mrb-state">
          {mrb.state}
        </span>
        <span className="chip">
          Range {price(mrb.rangeLow)} – {price(mrb.rangeHigh)} ({mrb.rangeCandles} of 6 candles)
        </span>
        <span className="chip">
          BUY at <span className="buy">{price(mrb.buyLevel)}</span>
        </span>
        <span className="chip">
          SELL at <span className="sell">{price(mrb.sellLevel)}</span>
        </span>
        <span className="chip">
          1R = SL = 1 × ATR20 = {num(mrb.oneR, 1)} · target 3R · entries until {mrb.lastEntry}
        </span>
      </div>
    </section>
  )
}

function checkpointState(r: GoldPetalCheckpoint): string {
  if (r.openTrade) return 'open trade'
  if (r.pending) return `${r.pending} at next open`
  if (r.tradedToday) return 'traded today'
  if (!r.valid) return 'before first candle'
  return r.price == null ? 'waiting' : 'watching'
}

function Checkpoints({ rows }: { rows: GoldPetalCheckpoint[] }) {
  return (
    <div className="table-wrap">
      <table className="data" aria-label="Checkpoints">
        <thead>
          <tr>
            {['Time (IST)', 'Close', 'BUY above', 'SELL below', 'Zone', 'Status'].map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.time}>
              <td>{r.time}</td>
              <td className="num">{price(r.price)}</td>
              <td className="num">{price(r.buyLevel)}</td>
              <td className="num">{price(r.sellLevel)}</td>
              <td>
                {r.zone === 'NONE' ? (
                  '–'
                ) : (
                  <span className={r.zone === 'BUY' ? 'buy' : 'sell'}>{r.zone}</span>
                )}
              </td>
              <td className="muted">{checkpointState(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ClosedTrades() {
  const { tz } = useUi()
  const trades = useQuery(goldPetalTradesOptions())
  const rows = trades.data ?? []
  const total = rows.reduce((a, t) => a + t.pnl, 0)
  return (
    <Panel
      title="Closed trades"
      subtitle={rows.length ? `${String(rows.length)} trades · ${inr(total, true)}` : undefined}
    >
      <ErrorBanner error={trades.error} />
      {trades.isPending ? (
        <Loading />
      ) : rows.length === 0 ? (
        <p className="muted">No closed trades yet.</p>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 480, overflowY: 'auto' }}>
          <table className="data">
            <thead>
              <tr>
                {['Strategy', 'Side', 'Grams', 'Entry', 'Exit', 'Reason', 'P&L', 'R', 'Days', 'Closed'].map(
                  (c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.tradeId}>
                  <td title={t.tradeId}>{ruleName(t)}</td>
                  <td>
                    <span className={t.side === 'BUY' ? 'buy' : 'sell'}>{t.side}</span>
                  </td>
                  <td className="num">{t.grams}</td>
                  <td className="num">{price(t.entryPrice)}</td>
                  <td className="num">{price(t.exitPrice)}</td>
                  <td>{EXIT_REASON_LABEL[t.exitReason] ?? t.exitReason}</td>
                  <td className={`num ${signClass(t.pnl)}`}>{inr(t.pnl, true)}</td>
                  <td className={`num ${signClass(t.rMultiple)}`}>{rMult(t.rMultiple)}</td>
                  <td className="num">{t.daysHeld}</td>
                  <td>{dateTime(Date.parse(t.exitAt), tz)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

type EventFilter = '' | 'skip' | 'alert'
const EVENT_FILTERS: { value: EventFilter; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'skip', label: 'Skipped signals' },
  { value: 'alert', label: 'Alerts' },
]

function Activity() {
  const { tz } = useUi()
  const [kind, setKind] = useState<EventFilter>('')
  const events = useQuery(goldPetalEventsOptions(kind))
  return (
    <Panel
      title="Activity"
      subtitle="Signals, entries, exits, stop moves, skipped signals with the reason, and alerts"
      actions={<Segmented label="Show" options={EVENT_FILTERS} value={kind} onChange={setKind} />}
    >
      <ErrorBanner error={events.error} />
      {events.isPending ? (
        <Loading />
      ) : (events.data ?? []).length === 0 ? (
        <p className="muted">Nothing yet.</p>
      ) : (
        <ul className="stack" style={{ gap: 6, maxHeight: 360, overflowY: 'auto', margin: 0, padding: 0 }}>
          {(events.data ?? []).map((e) => (
            <li key={e.eventKey} className="row" style={{ gap: 12, listStyle: 'none' }}>
              <span className="muted num" style={{ minWidth: 140 }}>
                {dateTime(Date.parse(e.at), tz)}
              </span>
              <span className="chip">{e.kind.replace('_', ' ')}</span>
              <span>{e.message}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Performance() {
  const { tz, theme } = useUi()
  const perf = useQuery(goldPetalPerformanceOptions())
  const p = perf.data
  const equity = useMemo(
    () => ({ days: (p?.curve ?? []).map((c) => c.day), values: (p?.curve ?? []).map((c) => c.equity) }),
    [p],
  )
  return (
    <Panel
      title="Results"
      subtitle="HAB + MRB + Trend Trade together, one point per trading day (open trades at the day's close)"
    >
      <ErrorBanner error={perf.error} />
      {!p ? (
        <Loading />
      ) : (
        <>
          <section aria-label="Results" className="grid-kpi">
            <Kpi label="Return" value={pct(p.totalReturnPct, 2, true)} tone={signClass(p.totalReturnPct)} />
            <Kpi label="Worst fall" value={pct(p.maxDrawdownPct, 1)} />
            <Kpi
              label="Win rate"
              value={pct(p.winRatePct, 1)}
              note={`${String(p.trades)} trades · profit factor ${num(p.profitFactor, 2)}`}
            />
            <Kpi label="Average trade" value={rMult(p.averageR)} note={`Sharpe ${num(p.sharpe, 2)}`} />
          </section>
          <StrategyResults rows={p.byStrategy} />
          {equity.days.length > 1 && (
            <SeriesChart equity={equity} tz={tz} theme={theme} height={220} label="Paper account equity" />
          )}
        </>
      )}
    </Panel>
  )
}

const STRATEGY_LABEL: Record<string, string> = {
  HAB: 'HAB · checkpoints',
  MRB: 'MRB · morning range',
  TREND: 'Trend Trade · 20-day average',
}

function StrategyResults({ rows }: { rows: GoldPetalStrategyResult[] }) {
  return (
    <div className="table-wrap" style={{ margin: '12px 0' }}>
      <table className="data" aria-label="Results by strategy">
        <thead>
          <tr>
            {['Strategy', 'Trades', 'Win rate', 'Profit factor', 'Average trade', 'P&L'].map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.strategy}>
              <td>{STRATEGY_LABEL[r.strategy] ?? r.strategy}</td>
              <td className="num">{r.trades}</td>
              <td className="num">{pct(r.winRatePct, 1)}</td>
              <td className="num">{num(r.profitFactor, 2)}</td>
              <td className={`num ${signClass(r.averageR)}`}>{rMult(r.averageR)}</td>
              <td className={`num ${signClass(r.pnl)}`}>{inr(r.pnl, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
