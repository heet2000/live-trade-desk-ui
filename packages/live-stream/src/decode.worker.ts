/// <reference lib="webworker" />
/* Decodes stream frames off the main thread: MessagePack (binary) or JSON (text). */
import { decode } from '@msgpack/msgpack'

declare const self: DedicatedWorkerGlobalScope

self.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
  try {
    const msg: unknown = typeof e.data === 'string' ? JSON.parse(e.data) : decode(new Uint8Array(e.data))
    self.postMessage({ ok: true, msg })
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) })
  }
}
