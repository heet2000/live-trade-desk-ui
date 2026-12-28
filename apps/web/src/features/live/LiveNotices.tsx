import type { LiveInstrument, LiveTick } from '@desk/live-stream'
import { Button, Notice, Skeleton } from '@desk/ui-kit'
import { StartAgainButton } from '../../shared/KillSwitch'
import { stoppedAt } from './tradeNumbers'

/** Prices stopped: say since when, keep every number grey, offer to reconnect. Stops are checked by the engine on the
 * server and by nothing else, so when the backend says that it does not run, the page says that too. */
export function StaleNotice({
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
    <Notice
      tone="warn"
      icon="wifi"
      action={
        <>
          {reconnecting && <span className="muted">Trying again…</span>}
          {!engineOff && <Button onClick={onReconnect}>Reconnect now</Button>}
        </>
      }
    >
      {engineOff
        ? `The trading engine is not running, so nothing checks your stops and targets now${since ? ` (last price at ${since})` : ''}. When it is back, it goes through the candles it missed.`
        : `Prices stopped${since ? ` at ${since}` : ''}, so this P&L is old. Your stops are checked on the server, not by this page.`}
    </Notice>
  )
}

/** The first sentence of a note is the news; what follows explains it. */
function FirstSentenceStrong({ children }: { children: string }) {
  const end = children.indexOf('. ')
  if (end < 0) return <strong>{children}</strong>
  return (
    <>
      <strong>{children.slice(0, end + 1)}</strong>
      {children.slice(end + 1)}
    </>
  )
}

/** Why no new trade opens now, in the words of the backend. */
export function HoldNotice({
  instrument,
  strategiesPaused,
}: {
  instrument: LiveInstrument | undefined
  strategiesPaused: number
}) {
  const note =
    instrument?.entriesNote ??
    (instrument?.heldBack
      ? `No new trades for now. The reason: ${instrument.heldBack}.`
      : strategiesPaused > 0
        ? 'Trading is stopped. Nothing new opens until you start it again.'
        : null)
  if (!note) return null
  return (
    <Notice tone="warn" icon="pause" action={strategiesPaused > 0 && <StartAgainButton />}>
      <FirstSentenceStrong>{note}</FirstSentenceStrong>
    </Notice>
  )
}

/** The exchange is closed: the price is right, but it is not new. */
export function ClosedNotice({
  tick,
  timeZone,
  now,
}: {
  tick: LiveTick | undefined
  timeZone: string
  now: number
}) {
  if (tick?.marketOpen !== false) return null
  return (
    <Notice tone="muted">
      <strong>Market closed.</strong> Last price at{' '}
      {stoppedAt(new Date(tick.time * 1000).toISOString(), timeZone, new Date(now))}.
    </Notice>
  )
}

/** Grey shapes in the final layout, so nothing jumps when the data comes. */
export function LoadingShapes() {
  return (
    <div className="live-content" aria-busy="true" aria-label="Loading live trades">
      <div className="live-summary">
        <Skeleton width={190} height={40} />
        <Skeleton width={120} height={20} />
        <Skeleton width={120} height={20} />
      </div>
      <div className="live-market">
        <div className="panel live-chart" />
        <div className="live-side" />
      </div>
    </div>
  )
}
