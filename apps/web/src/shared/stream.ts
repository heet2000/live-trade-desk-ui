import { createContext, useContext, useEffect } from 'react'

import type { DeskStream } from '@desk/live-stream'

/** The one desk WebSocket (`/api/v1/ws`) of this browser tab; AppLayout opens it after sign-in. */
export const DeskStreamContext = createContext<DeskStream | null>(null)

/** Subscribe to channels of the desk WebSocket while the component is mounted. */
export function useChannels(channels: string[]): void {
  const stream = useContext(DeskStreamContext)
  const key = channels.join('|')
  useEffect(() => {
    if (!stream || !key) return
    return stream.subscribe(key.split('|'))
  }, [stream, key])
}
