import { Chip, Figures, LoadError, Loading, Panel } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { PageTop } from '../../shared/PageTop'
import { when } from '../../shared/trading'
import { DayActivity } from './DayActivity'
import {
  count,
  milliseconds,
  seconds,
  STATUS_TONE,
  STATUS_WORD,
  useHealth,
  type HealthNumbers,
  type HealthPart,
} from './deskQueries'
import { HealthSummary } from './HealthSummary'
import { MissingDays } from './MissingDays'
import './desk.css'

/** Whether every part of the desk works, and what happened in the paper account. */
export function DeskPage() {
  const health = useHealth()
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const checked = health.data && when(health.data.checkedAt, timeZone)
  return (
    <>
      <PageTop
        title="Desk health"
        subtitle={checked ? `Checked ${checked.replace('Today', 'today')}` : 'Every part of the desk'}
      />
      {health.error && <LoadError error={health.error} missing="Desk health needs" />}
      {health.isPending && <Loading height={300} />}
      {health.data && (
        <>
          <HealthSummary
            parts={health.data.parts}
            feed={health.data.priceFeed ?? null}
            checkedAt={health.data.checkedAt}
          />
          <Parts parts={health.data.parts} timeZone={timeZone} />
          <Speed numbers={health.data.numbers} />
        </>
      )}
      <div className="desk-lists">
        <DayActivity />
        <MissingDays />
      </div>
    </>
  )
}

const STATUS_ICON = { ok: 'check', warning: 'warn', down: 'x' } as const

function Parts({ parts, timeZone }: { parts: HealthPart[]; timeZone: string }) {
  return (
    <ul className="desk-parts" aria-label="Parts of the desk">
      {parts.map((part) => (
        <li
          key={part.key}
          className="panel"
          title={part.lastSeen ? `Last seen: ${when(part.lastSeen, timeZone)}` : undefined}
        >
          <div>
            <h3>{part.name}</h3>
            <p className="muted">{part.message.replace(/\.$/, '')}</p>
          </div>
          <Chip tone={STATUS_TONE[part.status]} icon={STATUS_ICON[part.status]}>
            {STATUS_WORD[part.status]}
          </Chip>
        </li>
      ))}
    </ul>
  )
}

/** 95 of 100 answers took at most the time shown. */
function Speed({ numbers }: { numbers: HealthNumbers }) {
  return (
    <Panel title="Speed" className="desk-speed">
      <Figures
        plain
        items={[
          { label: 'Answer time', value: milliseconds(numbers.requestP95Ms) },
          { label: 'Database time', value: milliseconds(numbers.queryP95Ms) },
          { label: 'Engine step', value: milliseconds(numbers.engineStepMs) },
          { label: 'Age of last price', value: seconds(numbers.lastPriceAgeS) },
          {
            label: 'Failed requests',
            value: `${count(numbers.failedRequests)} of ${count(numbers.requests)}`,
          },
          { label: 'Task restarts', value: count(numbers.taskRestarts) },
        ]}
      />
    </Panel>
  )
}
