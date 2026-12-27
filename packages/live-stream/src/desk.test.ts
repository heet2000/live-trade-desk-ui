import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { addTicks, KEEP_TICKS, LIVE_CHANNEL, reduceFrame, ticksChannel, useDesk } from './desk-store'
import { DeskStream } from './desk-stream'
import type { LiveSnapshot, LiveTick } from './live-types'
import { FakeSocket } from './testing'

function stream() {
  const s = new DeskStream({
    url: 'ws://test/api/v1/ws',
    worker: false,
    batch: 'none',
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
  })
  s.connect()
  const sock = FakeSocket.last
  if (!sock) throw new Error('no socket')
  return { s, sock }
}

const snap = (strategiesRunning = 0): LiveSnapshot => ({
  asOf: '2026-12-27T09:00:00Z',
  currency: 'INR',
  feed: { status: 'live', lastTickAt: null },
  strategiesRunning,
  instruments: [],
})
const frame = (seq: number, type: 'snapshot' | 'delta', data: unknown = snap(seq)) => ({
  ch: LIVE_CHANNEL,
  seq,
  type,
  at: Date.now(),
  data,
})

beforeEach(() => {
  useDesk.getState().reset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const tick = (id: number, over: Partial<LiveTick> = {}): LiveTick => ({
  id,
  at: id,
  time: id,
  price: 9800,
  qty: 1,
  volume: id,
  bid: null,
  ask: null,
  ...over,
})
const gold = (...ticks: LiveTick[]) => ({ instrumentId: 'MCX-GOLDPETAL', ticks })
const GOLD = ticksChannel('MCX-GOLDPETAL')
const ids = () => useDesk.getState().ticks['MCX-GOLDPETAL']?.trades.map((t) => t.id)

describe('live ticks', () => {
  it('keeps every trade of every frame, also several in one frame and at the same price', () => {
    const { s, sock } = stream()
    s.subscribe([GOLD])
    sock.open()
    const push = (seq: number, type: 'snapshot' | 'delta', data: unknown) => {
      sock.push({ ch: GOLD, seq, type, at: Date.now(), data })
    }
    push(1, 'snapshot', gold(tick(1), tick(2)))
    push(2, 'delta', gold(tick(3)))
    push(3, 'delta', gold(tick(4), tick(5), tick(6)))
    expect(ids()).toEqual([1, 2, 3, 4, 5, 6])
    // a lost frame: the snapshot fills the hole and repeats nothing
    push(5, 'delta', gold(tick(8)))
    expect(sock.sent).toContainEqual({ op: 'resync', channel: GOLD })
    push(6, 'snapshot', gold(tick(5), tick(6), tick(7), tick(8)))
    expect(ids()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(useDesk.getState().live).toBeNull()
  })

  it('a change of the bid or the ask is the newest update but no trade', () => {
    const t = addTicks(addTicks(undefined, gold(tick(1))), gold(tick(2, { qty: 0, bid: 9799 })))
    expect(t?.last).toMatchObject({ id: 2, bid: 9799 })
    expect(t?.trades.map((x) => x.id)).toEqual([1])
    expect(addTicks(t, gold(tick(1)))?.last.id).toBe(2) // an old tick again
  })

  it('an empty frame changes nothing, and the list has an end', () => {
    expect(addTicks(undefined, gold())).toBeUndefined()
    const many = addTicks(undefined, gold(...Array.from({ length: KEEP_TICKS + 5 }, (_, i) => tick(i + 1))))
    expect(many?.trades).toHaveLength(KEEP_TICKS)
    expect(many?.trades[0]?.id).toBe(6)
  })

  it('keeps each instrument apart, and every value of an index counts (it has no volume)', () => {
    const nifty = {
      instrumentId: 'NSE-NIFTY50-INDEX',
      ticks: [1, 2].map((n) => tick(n, { qty: 0, volume: null })),
    }
    let s = reduceFrame(useDesk.getState(), GOLD, gold(tick(1)))
    s = reduceFrame(s, ticksChannel('NSE-NIFTY50-INDEX'), nifty)
    expect(s.ticks['MCX-GOLDPETAL']?.trades).toHaveLength(1)
    expect(s.ticks['NSE-NIFTY50-INDEX']?.trades).toHaveLength(2)
    expect(reduceFrame(s, ticksChannel('NEW'), { instrumentId: 'NEW', ticks: [] })).toBe(s)
  })
})

describe('desk store', () => {
  it('a live:summary frame replaces Live trades whole and notes when it arrived', () => {
    const s1 = reduceFrame(useDesk.getState(), LIVE_CHANNEL, snap(), 1234)
    expect(s1.live).toEqual(snap())
    expect(s1.liveAt).toBe(1234)
  })

  it('a frame of any other channel changes nothing', () => {
    const s0 = useDesk.getState()
    expect(reduceFrame(s0, 'strategy:a:pnl', { mtm: 5 })).toBe(s0)
  })

  it('seeds Live trades from the REST snapshot, but never over a channel frame', () => {
    useDesk.getState().seedLive(snap(1))
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
    useDesk.getState().seedLive(snap(2))
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
  })
})

describe('desk stream', () => {
  it('subscribes once per channel, re-subscribes after reconnect, unsubscribes the last user', () => {
    const { s, sock } = stream()
    const off1 = s.subscribe([LIVE_CHANNEL, 'alerts'])
    const off2 = s.subscribe([LIVE_CHANNEL])
    expect(sock.sent).toEqual([]) // not open yet
    sock.open()
    expect(sock.sent[0]).toEqual({ op: 'subscribe', channels: [LIVE_CHANNEL, 'alerts'] })
    expect(useDesk.getState().status).toBe('live')
    off2()
    off2() // twice changes nothing
    expect(sock.sent.some((m) => (m as { op: string }).op === 'unsubscribe')).toBe(false)
    off1()
    expect(sock.sent.at(-1)).toEqual({ op: 'unsubscribe', channels: [LIVE_CHANNEL, 'alerts'] })
    expect(s.channels()).toEqual([])
    s.close()
    expect(useDesk.getState().status).toBe('offline')
  })

  it('waits for the snapshot, applies deltas in order, and asks for a resync after a gap', () => {
    const { s, sock } = stream()
    sock.open()
    s.subscribe([LIVE_CHANNEL])
    sock.push(frame(4, 'delta')) // before any snapshot: ignored
    expect(useDesk.getState().live).toBeNull()
    sock.push(frame(1, 'snapshot'))
    sock.push(frame(2, 'delta'))
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)

    sock.push(frame(4, 'delta')) // 3 is missing
    expect(sock.sent.at(-1)).toEqual({ op: 'resync', channel: LIVE_CHANNEL })
    expect(useDesk.getState().stats).toMatchObject({ gaps: 1, resyncs: 1 })
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)
    sock.push(frame(5, 'delta')) // still waiting for the snapshot
    sock.push(frame(6, 'delta'))
    expect(sock.sent.filter((m) => (m as { op: string }).op === 'resync')).toHaveLength(1)
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)

    sock.push(frame(9, 'snapshot'))
    sock.push(frame(10, 'delta'))
    expect(useDesk.getState().live?.strategiesRunning).toBe(10)
    expect(useDesk.getState().stats.frames).toBe(4)
    s.close()
  })

  it('ignores frames of a channel it left, and counts error frames', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { s, sock } = stream()
    sock.open()
    s.subscribe([LIVE_CHANNEL])()
    sock.push(frame(1, 'snapshot'))
    expect(useDesk.getState().live).toBeNull()
    sock.push({
      ch: 'strategy:zz:pnl',
      type: 'error',
      at: Date.now(),
      data: { code: 'BAD_CHANNEL', message: 'x' },
    })
    sock.push({
      ch: LIVE_CHANNEL,
      type: 'error',
      at: Date.now(),
      data: { code: 'NOT_SUBSCRIBED', message: 'x' },
    })
    expect(useDesk.getState().stats.errors).toBe(2)
    expect(warn).toHaveBeenCalledTimes(1)
    s.close()
  })

  it('notes every message, heartbeats and answers to pings included', () => {
    vi.useFakeTimers()
    const { s, sock } = stream()
    vi.setSystemTime(1_000)
    sock.open()
    expect(useDesk.getState().heardAt).toBe(1_000)
    expect(sock.sent[0]).toMatchObject({ op: 'ping' })
    vi.setSystemTime(11_000)
    sock.push({ type: 'hb', at: 11_000 })
    expect(useDesk.getState().heardAt).toBe(11_000)
    vi.setSystemTime(21_000)
    sock.push({ type: 'pong', t: 20_990, at: 21_000 })
    expect(useDesk.getState().heardAt).toBe(21_000)
    vi.advanceTimersByTime(10_000)
    expect(sock.sent.filter((m) => (m as { op: string }).op === 'ping')).toHaveLength(2)
    s.close()
  })

  it('connects again with a growing wait after the server goes away, and subscribes again', () => {
    vi.useFakeTimers()
    const { s, sock } = stream()
    s.subscribe([LIVE_CHANNEL])
    sock.open()
    sock.drop()
    expect(useDesk.getState().status).toBe('reconnecting')
    vi.advanceTimersByTime(499)
    expect(FakeSocket.last).toBe(sock)
    vi.advanceTimersByTime(1)
    const second = FakeSocket.last
    expect(second).not.toBe(sock)
    second?.drop() // the first try failed: the next wait is longer
    vi.advanceTimersByTime(999)
    expect(FakeSocket.last).toBe(second)
    vi.advanceTimersByTime(1)
    const third = FakeSocket.last
    third?.open()
    expect(third?.sent[0]).toEqual({ op: 'subscribe', channels: [LIVE_CHANNEL] })
    expect(useDesk.getState().status).toBe('live')
    s.close()
    third?.drop()
    vi.advanceTimersByTime(20_000)
    expect(FakeSocket.last).toBe(third) // closed on purpose: no new connection
  })

  it('reports frame latency every 20 frames', () => {
    const { s, sock } = stream()
    sock.open()
    s.subscribe([LIVE_CHANNEL])
    sock.push(frame(1, 'snapshot'))
    for (let i = 2; i <= 20; i++) sock.push(frame(i, 'delta'))
    expect(useDesk.getState().stats.latencyMs).not.toBeNull()
    expect(useDesk.getState().stats.latencyP95).not.toBeNull()
    s.close()
  })

  it('reads JSON frames too, and logs a frame it cannot read', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { s, sock } = stream()
    sock.open()
    s.subscribe([LIVE_CHANNEL])
    sock.onmessage?.({ data: JSON.stringify(frame(1, 'snapshot')) })
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
    sock.onmessage?.({ data: '{not json' })
    expect(error).toHaveBeenCalledWith('desk stream decode failed', expect.any(String))
    s.close()
  })
})
