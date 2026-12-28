import type { LiveTick } from '@desk/live-stream'
import type { DotTone } from '@desk/ui-kit'

const MINUTE = 60_000

const ago = (milliseconds: number) =>
  milliseconds < 2 * MINUTE
    ? `${String(Math.max(0, Math.round(milliseconds / 1000)))} s ago`
    : milliseconds < 120 * MINUTE
      ? `${String(Math.floor(milliseconds / MINUTE))} min ago`
      : `${String(Math.floor(milliseconds / (60 * MINUTE)))} h ago`

/** Whether the prices on the page are live, and how old the newest one is. */
export function feedState({
  stale,
  connected,
  tick,
  lastTickAt,
  now,
}: {
  stale: boolean
  connected: boolean
  /** The newest price of the instrument on the chart. */
  tick: LiveTick | undefined
  lastTickAt: string | null
  now: number
}): { tone: DotTone; text: string } {
  if (stale) return { tone: 'warn', text: 'Prices stopped' }
  if (!connected) return { tone: 'muted', text: 'Connecting…' }
  // its market is closed, but the connection works: the notice on the page says since when
  if (tick?.marketOpen === false) return { tone: 'positive', text: 'Feed is on' }
  const at = tick?.at ?? (lastTickAt === null ? null : Date.parse(lastTickAt))
  if (at === null) return { tone: 'muted', text: 'No price yet' }
  return now - at < 2 * MINUTE
    ? { tone: 'positive', text: `Live, ${ago(now - at)}` }
    : { tone: 'muted', text: `Last price ${ago(now - at)}` }
}
