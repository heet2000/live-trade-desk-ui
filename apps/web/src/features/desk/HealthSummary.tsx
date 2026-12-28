import { Icon, Panel } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { timeOfDay } from '../../shared/trading'
import type { HealthPart, PriceFeedToday } from './deskQueries'
import { FeedTimeline } from './FeedTimeline'
import { healthInWords } from './healthInWords'

export function HealthSummary({
  parts,
  feed,
  checkedAt,
}: {
  parts: HealthPart[]
  feed: PriceFeedToday | null
  checkedAt: string
}) {
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const clock = (iso: string) => timeOfDay(iso, timeZone)
  const { tone, title, text } = healthInWords(parts, feed, clock)
  return (
    <Panel label="Summary" className="health-summary" data-tone={tone}>
      <div className="health-answer">
        <span className="icon-tile">
          <Icon name={tone === 'positive' ? 'check' : 'warn'} size={20} />
        </span>
        <div>
          <h2>{title}</h2>
          <p className="muted">{text}</p>
        </div>
      </div>
      {feed && <FeedTimeline feed={feed} now={checkedAt} clock={clock} />}
    </Panel>
  )
}
