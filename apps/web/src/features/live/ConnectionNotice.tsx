import { useContext } from 'react'

import { useDesk } from '@desk/live-stream'
import { useDisplaySettings } from '../../lib/displaySettings'
import { DeskStreamContext } from '../../shared/stream'
import { useNow } from '../../shared/useNow'
import { StaleNotice } from './LiveNotices'
import { pricesStopped, stoppedAt } from './tradeNumbers'

const NOT_KNOWN = { status: 'live', lastTickAt: null } as const

/** The bar of Live on every other page: the prices stopped, the connection is lost or the engine does not run. */
export function ConnectionNotice() {
  const feed = useDesk((state) => state.live?.feed) ?? NOT_KNOWN
  const status = useDesk((state) => state.status)
  const heardAt = useDesk((state) => state.heardAt)
  const timeZone = useDisplaySettings((state) => state.timeZone)
  const stream = useContext(DeskStreamContext)
  const now = useNow(5_000)
  if (!pricesStopped(feed, status, heardAt, now)) return null
  return (
    <StaleNotice
      since={feed.lastTickAt ? stoppedAt(feed.lastTickAt, timeZone, new Date(now)) : null}
      engineOff={status === 'live' && feed.status === 'offline'}
      reconnecting={status === 'reconnecting'}
      onReconnect={() => {
        stream?.close()
        stream?.connect()
      }}
    />
  )
}
