import { useId, useState } from 'react'

import { Button, Chip, Icon, LoadError, Loading, Panel, Segmented } from '@desk/ui-kit'
import { useDisplaySettings } from '../../lib/displaySettings'
import { shortDay } from '../../shared/days'
import { timeOfDay } from '../../shared/trading'
import { useDayActivity, type ActivityGroup, type Who } from './deskQueries'

const WHO: { value: Who; label: string }[] = [
  { value: 'everyone', label: 'Everything' },
  { value: 'people', label: 'By a person' },
  { value: 'rules', label: 'By the rules' },
]
/** What a person should look at. Every other kind is the normal work of the desk. */
const LOOK_AT = ['alert', 'limit', 'paused']

/** What happened today, or on an earlier day. The same thing many times is one line that opens to its times. */
export function DayActivity() {
  const [who, setWho] = useState<Who>('everyone')
  const [day, setDay] = useState<string | null>(null)
  const activity = useDayActivity(day, who)
  const groups = activity.data?.groups
  const previousDay = activity.data?.previousDay
  return (
    <Panel
      title={day ? `What happened on ${shortDay(day)}` : 'What happened today'}
      className="day-activity"
      actions={<Segmented label="Who did it" options={WHO} value={who} onChange={setWho} />}
    >
      {activity.error && <LoadError error={activity.error} missing="This list needs" />}
      {activity.isPending && <Loading />}
      {groups && groups.length > 0 && (
        <ul>
          {groups.map((group) => (
            <Group key={`${group.kind} ${group.actor ?? ''} ${group.message}`} group={group} today={!day} />
          ))}
        </ul>
      )}
      {groups?.length === 0 && <p className="muted">Nothing {day ? 'on this day' : 'yet today'}.</p>}
      {(day ?? previousDay) && (
        <div className="row">
          {previousDay && (
            <Button
              kind="quiet"
              onClick={() => {
                setDay(previousDay)
              }}
            >
              Show {shortDay(previousDay)}
            </Button>
          )}
          {day && (
            <Button
              kind="quiet"
              onClick={() => {
                setDay(null)
              }}
            >
              Back to today
            </Button>
          )}
        </div>
      )}
    </Panel>
  )
}

function Group({ group, today }: { group: ActivityGroup; today: boolean }) {
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const [open, setOpen] = useState(false)
  const timesId = useId()
  const [newest] = group.times
  const more = group.count - group.times.length
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={timesId}
        onClick={() => {
          setOpen(!open)
        }}
      >
        <span className="number dimmed">{newest && timeOfDay(newest, timeZone)}</span>
        <span>{group.message}</span>
        <Chip tone={LOOK_AT.includes(group.kind) ? 'warn' : 'info'}>
          {today ? `${String(group.count)} today` : `${String(group.count)}×`}
        </Chip>
        <Icon name={open ? 'chevronDown' : 'right'} />
      </button>
      {open && (
        <p id={timesId} className="muted">
          {group.actor ? `By ${group.actor}` : 'By the desk itself'}, at{' '}
          <span className="activity-times">
            {group.times.map((time) => timeOfDay(time, timeZone, true)).join(', ')}
          </span>
          {more > 0 && ` and ${String(more)} more`}.
        </p>
      )}
    </li>
  )
}
