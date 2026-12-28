import { StatusDot } from '@desk/ui-kit'
import { feedState } from './feedState'

export function FeedStatus(props: Parameters<typeof feedState>[0]) {
  const { tone, text } = feedState(props)
  return (
    <span className="feed-status">
      <StatusDot tone={tone} />
      {text}
    </span>
  )
}
