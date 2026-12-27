/// <reference lib="webworker" />
/* Decodes stream frames off the main thread: MessagePack (binary) or JSON (text). */
import { decode } from '@msgpack/msgpack'

declare const self: DedicatedWorkerGlobalScope

self.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
  const started = performance.now()
  try {
    const msg: unknown = typeof e.data === 'string' ? JSON.parse(e.data) : decode(new Uint8Array(e.data))
    self.postMessage({ ok: true, msg, decodeMs: performance.now() - started, bytes: byteLength(e.data) })
  } catch (err) {
    self.postMessage({ ok: false, error: String(err) })
  }
}

function byteLength(data: ArrayBuffer | string): number {
  return typeof data === 'string' ? data.length : data.byteLength
}
