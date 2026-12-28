import type { PriceFeedToday } from './deskQueries'

const HOUR = 3_600_000
const MOST_LABELS = 5

/** The trading day so far as a bar, with a mark at each moment the price feed dropped. Not there before the market
 * opens and on a day without trading. */
export function FeedTimeline({
  feed,
  now,
  clock,
}: {
  feed: PriceFeedToday
  now: string
  clock: (iso: string) => string
}) {
  if (!feed.opensAt || !feed.closesAt) return null
  const start = Date.parse(feed.opensAt)
  const end = Math.min(Date.parse(now), Date.parse(feed.closesAt))
  if (end <= start) return null
  const left = (at: number) => `${(((at - start) / (end - start)) * 100).toFixed(2)}%`
  const hours = (end - start) / HOUR
  const step = [1, 2, 3, 6].find((candidate) => hours / candidate < MOST_LABELS) ?? 6
  const labels = Array.from(
    { length: Math.floor(hours / step) + 1 },
    (_, index) => start + index * step * HOUR,
  )
    // one at the very end would hang over the edge
    .filter((at, index) => index === 0 || (end - at) / (end - start) > 0.04)
  return (
    <div className="feed-timeline">
      <div
        className="feed-bar"
        role="img"
        aria-label={`Price feed from ${clock(feed.opensAt)} to ${clock(new Date(end).toISOString())}: ${feed.drops.length ? `dropped at ${feed.drops.map(clock).join(', ')}` : 'it did not drop'}`}
      >
        {feed.drops
          .filter((drop) => Date.parse(drop) >= start && Date.parse(drop) <= end)
          .map((drop, index) => (
            <i
              key={`${drop} ${String(index)}`}
              style={{ left: left(Date.parse(drop)) }}
              title={clock(drop)}
            />
          ))}
      </div>
      <div className="feed-hours" aria-hidden="true">
        {labels.map((at) => (
          <span key={at} className="number" style={{ left: left(at) }}>
            {clock(new Date(at).toISOString())}
          </span>
        ))}
      </div>
    </div>
  )
}
