/// <reference lib="webworker" />
/* Decodes stream frames off the main thread: MessagePack (binary) or JSON (text). */
import { decode } from '@msgpack/msgpack'

declare const self: DedicatedWorkerGlobalScope

self.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
  try {
    const message: unknown =
      typeof event.data === 'string' ? JSON.parse(event.data) : decode(new Uint8Array(event.data))
    self.postMessage({ ok: true, message })
  } catch (error) {
    self.postMessage({ ok: false, error: String(error) })
  }
}
