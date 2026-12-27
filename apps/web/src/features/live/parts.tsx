import type { ReactNode } from 'react'

import { Ico } from '@desk/ui-kit'
import { clock, EXIT_WORD, inr, tone, type ClosedRow } from './model'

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
      <Ico name="wifi" size={18} />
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
      {!engineOff && (
        <button type="button" className="button-secondary" onClick={onReconnect}>
          Reconnect now
        </button>
      )}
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
            <span className="number dimmed phone-hidden" style={{ fontSize: 12 }}>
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

/** `slim`: a line or two under the chart, not the whole page. */
export function Empty({
  title,
  slim = false,
  children,
}: {
  title: string
  slim?: boolean
  children: ReactNode
}) {
  return (
    <div className={`live-empty${slim ? ' slim' : ''}`}>
      <h2>{title}</h2>
      {children}
    </div>
  )
}

/** Grey shapes in the final layout, so nothing jumps when the data comes. */
export function LoadingShapes() {
  return (
    <div aria-busy="true" aria-label="Loading live trades">
      <div className="live-head">
        {[190, 120, 120].map((width, index) => (
          <i
            key={width + index}
            className="live-skeleton"
            style={{
              width,
              height: index ? 18 : 34,
              background: 'var(--border-strong)',
              marginRight: 36,
            }}
          />
        ))}
      </div>
      <div style={{ paddingTop: 56 }}>
        {[320, 260, 380, 220, 300, 340, 240, 280].map((width, index) => (
          <div
            key={String(index)}
            style={{
              height: 52,
              borderBottom: '1px solid var(--border-soft)',
              display: 'flex',
              alignItems: 'center',
              padding: '0 24px',
            }}
          >
            <i className="live-skeleton" style={{ width: 150 }} />
            <i className="live-skeleton" style={{ width, marginLeft: 300, height: 6 }} />
            <i className="live-skeleton" style={{ width: 70, marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
    </div>
  )
}
