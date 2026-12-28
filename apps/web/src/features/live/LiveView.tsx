import type { ReactNode } from 'react'
import { Link } from 'react-router'

import type { LiveDepth, LiveInstrument, LiveSnapshot, LiveTicks } from '@desk/live-stream'
import { Button, Panel } from '@desk/ui-kit'
import type { Strategy } from '../../shared/registry'
import { Chart } from './Chart'
import { ClosedNotice, HoldNotice } from './LiveNotices'
import { LiveSummary, PriceSummary } from './LiveSummary'
import { MarketDepth } from './MarketDepth'
import { MarketToday } from './MarketToday'
import { NextEntries } from './NextEntries'
import { OpenTrades } from './OpenTrades'

/** A line with something to do about it. */
function CallToAction({ title, action, children }: { title: string; action: ReactNode; children: string }) {
  return (
    <Panel label={title} className="call-to-action">
      <div>
        <h2 className="section-title">{title}</h2>
        <p className="muted">{children}</p>
      </div>
      {action}
    </Panel>
  )
}

function whatRuns(snapshot: LiveSnapshot, strategies: Strategy[]) {
  const { strategiesRunning: running, strategiesPaused: paused = 0 } = snapshot
  const only = strategies.length === 1 ? strategies[0]?.name : undefined
  if (running > 0) {
    const who = only ?? `${String(running)} ${running === 1 ? 'strategy' : 'strategies'}`
    return running === 1
      ? `${who} is running and waits for a signal.`
      : `${who} are running and wait for a signal.`
  }
  if (paused > 0) return `${only ?? 'Trading'} is stopped. Nothing new opens until you start it again.`
  return 'No strategy is paper trading right now.'
}

/** One tab of Live. `counted`: the instruments whose trades it shows (all of them on "All live"). */
export function LiveView({
  snapshot,
  instrument,
  counted,
  chartOnly,
  strategies,
  ticks,
  depth,
  stale,
  notice,
  timeZone,
  now,
  chosen,
  closing,
  onChoose,
  onHide,
}: {
  snapshot: LiveSnapshot
  /** The one on the chart. */
  instrument: LiveInstrument | undefined
  counted: LiveInstrument[]
  /** No strategy trades it: a price and a chart, nothing else. */
  chartOnly: boolean
  strategies: Strategy[]
  ticks: LiveTicks | undefined
  depth: LiveDepth | undefined
  stale: boolean
  /** Prices stopped. */
  notice: ReactNode
  timeZone: string
  now: number
  chosen: string | null
  closing: Set<string>
  onChoose: (tradeKey: string) => void
  onHide: () => void
}) {
  const tick = ticks?.last
  const chart = instrument && (
    <Chart instrument={instrument} timeZone={timeZone} chosen={chosen} stale={stale} />
  )
  if (instrument && chartOnly)
    return (
      <div className="live-content">
        <PriceSummary instrument={instrument} stale={stale} />
        {notice}
        <ClosedNotice tick={tick} timeZone={timeZone} now={now} />
        {chart}
        <CallToAction
          title={`No strategy trades ${instrument.name}`}
          action={<Button onClick={onHide}>Hide tab</Button>}
        >
          This tab only shows its live chart. Hide it when you are done.
        </CallToAction>
      </div>
    )
  const withTrades = counted.filter((item) => item.trades.length > 0)
  const only = strategies.length === 1 ? strategies[0] : undefined
  const noTrades = (
    <CallToAction
      title="No open trades"
      action={
        <Link
          className="button-secondary"
          to={only ? `/strategies/${encodeURIComponent(only.strategyId)}` : '/strategies'}
        >
          {only ? 'See its rules' : 'See strategies'}
        </Link>
      }
    >
      {whatRuns(snapshot, strategies)}
    </CallToAction>
  )
  return (
    <div className="live-content" data-trades={withTrades.length > 0 || undefined}>
      <LiveSummary instrument={instrument} counted={counted} stale={stale} />
      {notice}
      <HoldNotice instrument={instrument} strategiesPaused={snapshot.strategiesPaused ?? 0} />
      <ClosedNotice tick={tick} timeZone={timeZone} now={now} />
      {instrument && (
        <div className="live-market">
          {chart}
          <div className="live-side">
            <MarketDepth instrument={instrument} depth={depth} />
            <MarketToday instrument={instrument} tick={tick} />
            {!withTrades.length && noTrades}
          </div>
        </div>
      )}
      {withTrades.length > 0 && (
        <div className="live-trades">
          {withTrades.map((item) => (
            <OpenTrades
              key={item.instrumentId}
              instrument={item}
              stale={stale}
              chosen={chosen}
              closing={closing}
              onChoose={onChoose}
            />
          ))}
        </div>
      )}
      {!instrument && !withTrades.length && noTrades}
      {instrument && !stale && <NextEntries instrument={instrument} />}
    </div>
  )
}
