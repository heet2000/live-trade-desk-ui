import type { components } from '@desk/api-client'

type Schemas = components['schemas']

/* Every message of the desk WebSocket (`/api/v1/ws`), generated from the backend's schema (`make gen-types`). Never
 * write one by hand: a name that the backend changes must fail the type check here. */

/** From the server. */
export type DeskFrame =
  Schemas['DeskDataFrame'] | Schemas['DeskErrorFrame'] | Schemas['DeskPong'] | Schemas['DeskHeartbeat']

/** To the server. */
export type DeskRequest = Schemas['DeskChannelsRequest'] | Schemas['DeskResyncRequest'] | Schemas['DeskPing']
