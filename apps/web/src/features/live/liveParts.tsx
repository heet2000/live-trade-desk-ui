import type { ReactNode } from 'react'

import { Button, Icon, Skeleton } from '@desk/ui-kit'
import { clock, EXIT_WORD, inr, tone, type ClosedRow } from './tradeNumbers'

export function Head({
  label,
  value,
  stale,
  children,
  action,
}: {
  label: string
  value: number
  stale: boolean
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="live-head">
      <div className="head-total">
        <span>{label}</span>
        <div className={`number ${stale ? 'dimmed' : tone(value)}`} data-testid="head-total">
          {inr(value)}
        </div>
      </div>
      {children}
      <span className="grow" />
      {action}
    </div>
  )
}

export function Fact({
  label,
  value,
  className = '',
  extra,
}: {
  label: string
  value: string
  className?: string
  extra?: ReactNode
}) {
  return (
    <div className="live-fact">
      <span>{label}</span>
      <b className={`number ${className}`}>{value}</b>
      {extra}
    </div>
  )
}

/** Prices stopped: say since when, keep every number grey, offer to reconnect. Stops are checked by the engine on the
 * server and by nothing else, so when the backend says that it does not run, the page says that too. */
export function StaleBanner({
  since,
  engineOff,
  reconnecting,
  onReconnect,
}: {
  since: string | null
  engineOff: boolean
  reconnecting: boolean
  onReconnect: () => void
}) {
  return (
    <div className="live-banner" role="alert">
      <Icon name="wifi" size={18} />
      {engineOff ? (
        <span className="live-banner-text">
          The trading engine is not running, so nothing checks your stops and targets now
          {since ? ` (last price at ${since})` : ''}. When it is back, it goes through the candles it missed.
        </span>
      ) : (
        <span className="live-banner-text">
          Prices stopped{since ? ` at ${since}` : ''}, so this P&amp;L is old. Your stops are checked on the
          server, not by this page.
        </span>
      )}
      {reconnecting && <span className="muted">Trying again…</span>}
      {!engineOff && <Button onClick={onReconnect}>Reconnect now</Button>}
    </div>
  )
}

export function ClosedToday({ rows, timeZone }: { rows: ClosedRow[]; timeZone: string }) {
  return (
    <section className="live-closed" aria-label="Closed today">
      <h2>Closed today</h2>
      {rows.length ? (
        rows.map((row) => (
          <div className="closed-row" key={row.key}>
            <span>{row.what}</span>
            <span className="dimmed phone-hidden">{row.closed.strategyName}</span>
            <span className="number dimmed phone-hidden small-text">
              {clock(row.closed.closedAt, timeZone)}
            </span>
            <span className="dimmed phone-hidden">{EXIT_WORD[row.closed.reason] ?? 'Closed'}</span>
            <span className={`number align-end ${tone(row.closed.pnl)}`}>{inr(row.closed.pnl)}</span>
          </div>
        ))
      ) : (
        <p>Nothing closed yet today.</p>
      )}
    </section>
  )
}

/** Grey shapes in the final layout, so nothing jumps when the data comes. */
export function LoadingShapes() {
  return (
    <div aria-busy="true" aria-label="Loading live trades">
      <div className="live-head">
        <Skeleton width={190} height={34} />
        <Skeleton width={120} height={18} />
        <Skeleton width={120} height={18} />
      </div>
      <div className="live-loading-rows">
        {[320, 260, 380, 220, 300, 340, 240, 280].map((width, index) => (
          <div key={String(index)}>
            <Skeleton width={150} />
            <Skeleton width={width} height={6} />
            <Skeleton width={70} />
          </div>
        ))}
      </div>
    </div>
  )
}
