import { isMissingApi } from '@desk/api-client'
import {
  Chip,
  DataTable,
  ErrorBanner,
  Figures,
  Loading,
  MoreButton,
  Notice,
  PageHeader,
  Panel,
  Segmented,
  Stack,
} from '@desk/ui-kit'
import { useState } from 'react'

import { useDisplaySettings } from '../../lib/displaySettings'
import { when } from '../../shared/trading'
import {
  count,
  daysInWords,
  kindWord,
  milliseconds,
  seconds,
  STATUS_TONE,
  STATUS_WORD,
  useActivity,
  useCandleGaps,
  useHealth,
  type HealthNumbers,
  type HealthPart,
  type Who,
} from './deskQueries'

/** Whether every part of the desk works, and what happened in the paper account. */
export function DeskPage() {
  const health = useHealth()
  const timeZone = useDisplaySettings((state) => state.timeZone)
  return (
    <Stack>
      <PageHeader
        title="Desk health"
        subtitle={
          health.data ? `Checked: ${when(health.data.checkedAt, timeZone)}` : 'Every part of the desk'
        }
      />
      {isMissingApi(health.error) ? (
        <Notice>Desk health needs a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={health.error} />
      )}
      {health.isPending && <Loading height={300} />}
      {health.data && (
        <>
          <Parts parts={health.data.parts} timeZone={timeZone} />
          <Numbers numbers={health.data.numbers} />
        </>
      )}
      <PriceHistory />
      <Activity timeZone={timeZone} />
    </Stack>
  )
}

function Parts({ parts, timeZone }: { parts: HealthPart[]; timeZone: string }) {
  return (
    <Panel title="Parts of the desk">
      <DataTable label="Parts of the desk">
        <thead>
          <tr>
            <th scope="col">Part</th>
            <th scope="col">State</th>
            <th scope="col">What it says</th>
            <th scope="col">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {parts.map((part) => (
            <tr key={part.key}>
              <td>{part.name}</td>
              <td>
                <Chip tone={STATUS_TONE[part.status]} dot>
                  {STATUS_WORD[part.status]}
                </Chip>
              </td>
              <td>{part.message}</td>
              <td className="number">{part.lastSeen ? when(part.lastSeen, timeZone) : ''}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </Panel>
  )
}

function Numbers({ numbers }: { numbers: HealthNumbers }) {
  return (
    <Panel
      title="Numbers"
      subtitle="Now, or since the backend started. 95 of 100 took at most the time shown."
    >
      <Figures
        items={[
          { label: 'Answer time', value: milliseconds(numbers.requestP95Ms) },
          { label: 'Database time', value: milliseconds(numbers.queryP95Ms) },
          { label: 'Requests', value: count(numbers.requests) },
          { label: 'Failed requests', value: count(numbers.failedRequests) },
          { label: 'Engine step', value: milliseconds(numbers.engineStepMs) },
          { label: 'Age of last price', value: seconds(numbers.lastPriceAgeS) },
          { label: 'Prices waiting', value: count(numbers.pricesWaiting) },
          { label: 'Open pages', value: count(numbers.openPages) },
          { label: 'Jobs waiting', value: count(numbers.jobsWaiting) },
          { label: 'Oldest job', value: seconds(numbers.oldestJobS) },
          { label: 'Jobs given up', value: count(numbers.jobsGivenUp) },
          { label: 'Alerts lost today', value: count(numbers.alertsLost) },
          { label: 'Task restarts', value: count(numbers.taskRestarts) },
        ]}
      />
    </Panel>
  )
}

function PriceHistory() {
  const gaps = useCandleGaps()
  return (
    <Panel
      title="Price history"
      subtitle="Days on which another instrument of the exchange has candles and this one has none, or fewer"
    >
      {isMissingApi(gaps.error) ? (
        <Notice>This check needs a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={gaps.error} />
      )}
      {gaps.isPending && <Loading />}
      {gaps.data && gaps.data.length > 0 && (
        <DataTable label="Price history">
          <thead>
            <tr>
              <th scope="col">Instrument</th>
              <th scope="col">Missing days</th>
              <th scope="col">Days that end early</th>
            </tr>
          </thead>
          <tbody>
            {gaps.data.map((file) => (
              <tr key={file.name}>
                <td>{file.description}</td>
                <td>{daysInWords(file.missing, file.missingCount)}</td>
                <td>{daysInWords(file.early, file.earlyCount)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {gaps.data?.length === 0 && <p className="muted">No price history is downloaded yet.</p>}
    </Panel>
  )
}

const WHO: { value: Who; label: string }[] = [
  { value: 'everyone', label: 'Everything' },
  { value: 'people', label: 'By a person' },
  { value: 'rules', label: 'By the rules' },
]

function Activity({ timeZone }: { timeZone: string }) {
  const [who, setWho] = useState<Who>('everyone')
  const activity = useActivity(who)
  const items = activity.data?.pages.flatMap((page) => page.items)
  return (
    <Panel
      title="What happened"
      subtitle="Newest first"
      actions={<Segmented label="Who did it" options={WHO} value={who} onChange={setWho} />}
    >
      {isMissingApi(activity.error) ? (
        <Notice>This list needs a newer backend. Update the backend and restart it.</Notice>
      ) : (
        <ErrorBanner error={activity.error} />
      )}
      {activity.isPending && <Loading />}
      {items && items.length > 0 && (
        <DataTable label="What happened">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">What</th>
              <th scope="col">Details</th>
              <th scope="col">Who</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.key}>
                <td className="number">{when(item.at, timeZone)}</td>
                <td>{kindWord(item.kind)}</td>
                <td>{item.message}</td>
                <td>{item.actor ?? 'The rules'}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {items?.length === 0 && <p className="muted">Nothing yet.</p>}
      <MoreButton query={activity} />
    </Panel>
  )
}
