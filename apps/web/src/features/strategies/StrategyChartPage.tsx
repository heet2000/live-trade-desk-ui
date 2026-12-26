import { useState } from 'react'
import { useParams } from 'react-router'

import { StrategyChart } from '@desk/charts'
import { useDesk } from '@desk/live-stream'
import type { StrategyTabSnapshot } from '@desk/live-stream'
import { ErrorBanner, Kpi, Loading, Panel, Segmented, Side, UsageBar } from '@desk/ui-kit'
import { dateTime, EXIT_LABEL, money, num, pct, price, rMult, signClass, timeOf } from '@desk/ui-kit/format'
import { useUi } from '../../lib/ui'
import { stateLabel } from '../../shared/registry'
import { useChannels } from '../../shared/stream'
import { STATE_DOT, strategyChannels, useStrategyTab, useTodayTrades } from './strategyTab'
import './strategy.css'

type Tf = '5m' | '15m' | '1h' | '4h'
const TFS: Tf[] = ['5m', '15m', '1h', '4h']

/** One strategy live: its chart in its own timeframe, entries and exits, SL/TP lines, position, orders, risk. */
export function StrategyChartPage() {
  const { strategyId = '' } = useParams()
  const [tabTf, setTabTf] = useState<Tf | null>(null)
  const tab = useStrategyTab(strategyId, tabTf)

  if (tab.isPending) return <Loading height={480} />
  if (tab.isError) return <ErrorBanner error={tab.error} />
  const native = tab.data.strategy.timeframe
  return (
    <TabBody
      t={tab.data}
      timeframe={tabTf ?? native}
      onTimeframe={(tf) => {
        setTabTf(tf === native ? null : tf)
      }}
    />
  )
}

function TabBody({
  t,
  timeframe,
  onTimeframe,
}: {
  t: StrategyTabSnapshot
  timeframe: string
  onTimeframe: (tf: Tf) => void
}) {
  const strategyId = t.strategy.strategyId
  useChannels(strategyChannels(strategyId, timeframe))
  const { tz, theme } = useUi()
  const pnl = useDesk((s) => s.pnl[strategyId]) ?? t.pnl
  const positions = useDesk((s) => s.positions[strategyId]) ?? []
  const orders = useDesk((s) => s.orders[strategyId]) ?? []
  const signals = useDesk((s) => s.signals[strategyId]) ?? []
  const exits = useDesk((s) => s.trades[strategyId]?.filter((m) => m.kind === 'exit').length ?? 0)
  const today = useTodayTrades(strategyId, t.asOf.slice(0, 10), exits, t.today)

  const state = t.strategy.state
  const ccy = t.instrument.currency
  const live = state === 'LIVE'
  return (
    <div className={`stack${live ? ' live-outline' : ''}`} style={{ gap: 16 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h1 row" style={{ gap: 10 }}>
            <span className={`dot ${STATE_DOT[state] ?? 'idle'}`} />
            {t.strategy.name}
          </h2>
          <span className="muted num">
            {t.strategy.strategyId}@{t.strategy.version} · {t.instrument.instrumentId} ({t.instrument.name}) ·{' '}
            {stateLabel(state)} · {t.deployment.mode} · clock{' '}
            {t.deployment.simTime ? dateTime(Date.parse(t.deployment.simTime), tz) : '–'}
          </span>
        </div>
        <div className="row">
          <Segmented<Tf>
            label="Chart timeframe"
            value={timeframe as Tf}
            options={TFS.map((v) => ({ value: v, label: v === t.strategy.timeframe ? `${v} ·` : v }))}
            onChange={onTimeframe}
          />
        </div>
      </header>

      <div className="grid-kpi">
        <Kpi label="Day P&L" value={`${money(pnl.dayPnl ?? 0, true)} ${ccy}`} tone={signClass(pnl.dayPnl)} />
        <Kpi label="Open MTM" value={money(pnl.mtm ?? 0, true)} tone={signClass(pnl.mtm)} />
        <Kpi
          label="Realized since start"
          value={money(pnl.realized ?? 0, true)}
          tone={signClass(pnl.realized)}
          note={`costs ${money(pnl.costs ?? 0)}`}
        />
        <div className="panel" style={{ padding: 16 }}>
          <UsageBar
            label="Daily risk used"
            used={pnl.riskUsedPct ?? 0}
            limit={100}
            text={pct(pnl.riskUsedPct ?? 0, 0)}
          />
          <span className="muted" style={{ display: 'block', marginTop: 8 }}>
            last {price(pnl.lastPrice)} · {pnl.status ?? '–'}
          </span>
        </div>
      </div>

      <Panel
        title={`${t.instrument.symbol} · ${timeframe}`}
        subtitle="This strategy's trades only. Arrows are entries, circles exits (with R); lines show each open position's entry, stop and target."
      >
        <StrategyChart strategyId={strategyId} timeframe={timeframe} tz={tz} theme={theme} height={440} />
      </Panel>

      <div className="desk-2col">
        <Panel title="Open positions" subtitle={positions.length ? undefined : 'Flat: waiting for a signal'}>
          {positions.length > 0 && (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Side</th>
                    <th>Tag</th>
                    <th className="right">Qty</th>
                    <th className="right">Entry</th>
                    <th className="right">Stop</th>
                    <th className="right">Target</th>
                    <th className="right">MTM</th>
                    <th className="right">R</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.positionKey}>
                      <td>
                        <Side side={p.side} />
                      </td>
                      <td>{p.tag}</td>
                      <td className="right num">{num(p.qty, 2)}</td>
                      <td className="right num">{price(p.entry)}</td>
                      <td className="right num neg">{price(p.stop)}</td>
                      <td className="right num pos">{price(p.target)}</td>
                      <td className={`right num ${signClass(p.mtm)}`}>{money(p.mtm, true)}</td>
                      <td className={`right num ${signClass(p.r)}`}>{rMult(p.r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Working orders" subtitle={orders.length ? undefined : 'None'}>
          {orders.length > 0 && (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Side</th>
                    <th>Tag</th>
                    <th className="right">Level</th>
                    <th className="right">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.orderId}>
                      <td>
                        <Side side={o.side} />
                      </td>
                      <td>{o.tag}</td>
                      <td className="right num">{price(o.level)}</td>
                      <td className="right num">{num(o.qty, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="desk-2col">
        <Panel title="Today's trades" subtitle={today.length ? undefined : 'No closed trades today'}>
          {today.length > 0 && (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Exit</th>
                    <th>Side</th>
                    <th>Tag</th>
                    <th>Reason</th>
                    <th className="right">R</th>
                    <th className="right">P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {today.map((e) => (
                    <tr key={e.tradeId}>
                      <td className="num">{timeOf(Date.parse(e.exitAt), tz)}</td>
                      <td>
                        <Side side={e.side} />
                      </td>
                      <td>{e.tag}</td>
                      <td>{EXIT_LABEL[e.exitReason] ?? e.exitReason}</td>
                      <td className={`right num ${signClass(e.rMultiple)}`}>{rMult(e.rMultiple)}</td>
                      <td className={`right num ${signClass(e.pnl)}`}>{money(e.pnl, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Signals" subtitle={signals.length ? 'Newest first' : 'No signals yet'}>
          {signals.length > 0 && (
            <ul className="desk-signals">
              {signals
                .slice(-12)
                .reverse()
                .map((s) => (
                  <li key={`${String(s.time)}-${s.tag}-${s.status}`} className="row" style={{ gap: 8 }}>
                    <span className="num muted">{timeOf(s.time * 1000, tz)}</span>
                    <Side side={s.side} />
                    <span>{s.tag}</span>
                    <span className="chip">{s.status}</span>
                    <span className="muted">{s.reason}</span>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
