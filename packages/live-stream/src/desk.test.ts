import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { addTicks, KEEP_TICKS, LIVE_CHANNEL, reduceFrame, ticksChannel, useDesk } from './deskStore'
import { DeskStream } from './deskStream'
import type { LiveSnapshot, LiveTick } from './liveTypes'
import { FakeSocket } from './testing'

function stream() {
  const desk = new DeskStream({
    url: 'ws://test/api/v1/ws',
    worker: false,
    batch: 'none',
    WebSocketClass: FakeSocket as unknown as typeof WebSocket,
  })
  desk.connect()
  const socket = FakeSocket.last
  if (!socket) throw new Error('no socket')
  return { desk, socket }
}

const snapshot = (strategiesRunning = 0): LiveSnapshot => ({
  asOf: '2026-12-27T09:00:00Z',
  currency: 'INR',
  feed: { status: 'live', lastTickAt: null },
  strategiesRunning,
  instruments: [],
})
const frame = (seq: number, type: 'snapshot' | 'delta', data: unknown = snapshot(seq)) => ({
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

// eslint-disable-next-line id-length -- the backend's name for this key
const pong = (pingedAt: number, at: number) => ({ type: 'pong', t: pingedAt, at })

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
const ids = () => useDesk.getState().ticks['MCX-GOLDPETAL']?.trades.map((tick) => tick.id)

describe('live ticks', () => {
  it('keeps every trade of every frame, also several in one frame and at the same price', () => {
    const { desk, socket } = stream()
    desk.subscribe([GOLD])
    socket.open()
    const push = (seq: number, type: 'snapshot' | 'delta', data: unknown) => {
      socket.push({ ch: GOLD, seq, type, at: Date.now(), data })
    }
    push(1, 'snapshot', gold(tick(1), tick(2)))
    push(2, 'delta', gold(tick(3)))
    push(3, 'delta', gold(tick(4), tick(5), tick(6)))
    expect(ids()).toEqual([1, 2, 3, 4, 5, 6])
    // a lost frame: the snapshot fills the hole and repeats nothing
    push(5, 'delta', gold(tick(8)))
    expect(socket.sent).toContainEqual({ op: 'resync', channel: GOLD })
    push(6, 'snapshot', gold(tick(5), tick(6), tick(7), tick(8)))
    expect(ids()).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(useDesk.getState().live).toBeNull()
  })

  it('a change of the bid or the ask is the newest update but no trade', () => {
    const ticks = addTicks(addTicks(undefined, gold(tick(1))), gold(tick(2, { qty: 0, bid: 9799 })))
    expect(ticks?.last).toMatchObject({ id: 2, bid: 9799 })
    expect(ticks?.trades.map((trade) => trade.id)).toEqual([1])
    expect(addTicks(ticks, gold(tick(1)))?.last.id).toBe(2) // an old tick again
  })

  it('the last value of a closed market is the newest price but no trade', () => {
    const ticks = addTicks(
      addTicks(undefined, gold(tick(1))),
      gold(tick(2, { qty: 0, volume: null, price: 9810, marketOpen: false })),
    )
    expect(ticks?.last).toMatchObject({ id: 2, price: 9810 })
    expect(ticks?.trades.map((trade) => trade.id)).toEqual([1])
  })

  it('an empty frame changes nothing, and the list has an end', () => {
    expect(addTicks(undefined, gold())).toBeUndefined()
    const many = addTicks(
      undefined,
      gold(...Array.from({ length: KEEP_TICKS + 5 }, (_, index) => tick(index + 1))),
    )
    expect(many?.trades).toHaveLength(KEEP_TICKS)
    expect(many?.trades[0]?.id).toBe(6)
  })

  it('keeps each instrument apart, and every value of an index counts (it has no volume)', () => {
    const nifty = {
      instrumentId: 'NSE-NIFTY50-INDEX',
      ticks: [1, 2].map((number) => tick(number, { qty: 0, volume: null })),
    }
    let state = reduceFrame(useDesk.getState(), GOLD, gold(tick(1)))
    state = reduceFrame(state, ticksChannel('NSE-NIFTY50-INDEX'), nifty)
    expect(state.ticks['MCX-GOLDPETAL']?.trades).toHaveLength(1)
    expect(state.ticks['NSE-NIFTY50-INDEX']?.trades).toHaveLength(2)
    expect(reduceFrame(state, ticksChannel('NEW'), { instrumentId: 'NEW', ticks: [] })).toBe(state)
  })
})

describe('desk store', () => {
  it('a live:summary frame replaces Live trades whole and notes when it arrived', () => {
    const after = reduceFrame(useDesk.getState(), LIVE_CHANNEL, snapshot(), 1234)
    expect(after.live).toEqual(snapshot())
    expect(after.liveAt).toBe(1234)
  })

  it('a frame of any other channel changes nothing', () => {
    const before = useDesk.getState()
    expect(reduceFrame(before, 'strategy:a:pnl', { openValue: 5 })).toBe(before)
  })

  it('seeds Live trades from the REST snapshot, but never over a channel frame', () => {
    useDesk.getState().seedLive(snapshot(1))
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
    useDesk.getState().seedLive(snapshot(2))
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
  })
})

describe('desk stream', () => {
  it('subscribes once per channel, re-subscribes after reconnect, unsubscribes the last user', () => {
    const { desk, socket } = stream()
    const stopFirst = desk.subscribe([LIVE_CHANNEL, 'alerts'])
    const stopSecond = desk.subscribe([LIVE_CHANNEL])
    expect(socket.sent).toEqual([]) // not open yet
    socket.open()
    expect(socket.sent[0]).toEqual({ op: 'subscribe', channels: [LIVE_CHANNEL, 'alerts'] })
    expect(useDesk.getState().status).toBe('live')
    stopSecond()
    stopSecond() // twice changes nothing
    expect(socket.sent.some((message) => (message as { op: string }).op === 'unsubscribe')).toBe(false)
    stopFirst()
    expect(socket.sent.at(-1)).toEqual({ op: 'unsubscribe', channels: [LIVE_CHANNEL, 'alerts'] })
    expect(desk.channels()).toEqual([])
    desk.close()
    expect(useDesk.getState().status).toBe('offline')
  })

  it('waits for the snapshot, applies deltas in order, and asks for a resync after a gap', () => {
    const { desk, socket } = stream()
    socket.open()
    desk.subscribe([LIVE_CHANNEL])
    socket.push(frame(4, 'delta')) // before any snapshot: ignored
    expect(useDesk.getState().live).toBeNull()
    socket.push(frame(1, 'snapshot'))
    socket.push(frame(2, 'delta'))
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)

    socket.push(frame(4, 'delta')) // 3 is missing
    expect(socket.sent.at(-1)).toEqual({ op: 'resync', channel: LIVE_CHANNEL })
    expect(useDesk.getState().stats).toMatchObject({ gaps: 1, resyncs: 1 })
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)
    socket.push(frame(5, 'delta')) // still waiting for the snapshot
    socket.push(frame(6, 'delta'))
    expect(socket.sent.filter((message) => (message as { op: string }).op === 'resync')).toHaveLength(1)
    expect(useDesk.getState().live?.strategiesRunning).toBe(2)

    socket.push(frame(9, 'snapshot'))
    socket.push(frame(10, 'delta'))
    expect(useDesk.getState().live?.strategiesRunning).toBe(10)
    expect(useDesk.getState().stats.frames).toBe(4)
    desk.close()
  })

  it('ignores frames of a channel it left, and counts error frames', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { desk, socket } = stream()
    socket.open()
    desk.subscribe([LIVE_CHANNEL])()
    socket.push(frame(1, 'snapshot'))
    expect(useDesk.getState().live).toBeNull()
    socket.push({
      ch: 'strategy:zz:pnl',
      type: 'error',
      at: Date.now(),
      data: { code: 'BAD_CHANNEL', message: 'x' },
    })
    socket.push({
      ch: LIVE_CHANNEL,
      type: 'error',
      at: Date.now(),
      data: { code: 'NOT_SUBSCRIBED', message: 'x' },
    })
    expect(useDesk.getState().stats.errors).toBe(2)
    expect(warn).toHaveBeenCalledTimes(1)
    desk.close()
  })

  it('notes every message, heartbeats and answers to pings included', () => {
    vi.useFakeTimers()
    const { desk, socket } = stream()
    vi.setSystemTime(1_000)
    socket.open()
    expect(useDesk.getState().heardAt).toBe(1_000)
    expect(socket.sent[0]).toMatchObject({ op: 'ping' })
    vi.setSystemTime(11_000)
    socket.push({ type: 'hb', at: 11_000 })
    expect(useDesk.getState().heardAt).toBe(11_000)
    vi.setSystemTime(21_000)
    socket.push(pong(20_990, 21_000))
    expect(useDesk.getState().heardAt).toBe(21_000)
    vi.advanceTimersByTime(10_000)
    expect(socket.sent.filter((message) => (message as { op: string }).op === 'ping')).toHaveLength(2)
    desk.close()
  })

  it('connects again with a growing wait after the server goes away, and subscribes again', () => {
    vi.useFakeTimers()
    const { desk, socket } = stream()
    desk.subscribe([LIVE_CHANNEL])
    socket.open()
    socket.drop()
    expect(useDesk.getState().status).toBe('reconnecting')
    vi.advanceTimersByTime(499)
    expect(FakeSocket.last).toBe(socket)
    vi.advanceTimersByTime(1)
    const second = FakeSocket.last
    expect(second).not.toBe(socket)
    second?.drop() // the first try failed: the next wait is longer
    vi.advanceTimersByTime(999)
    expect(FakeSocket.last).toBe(second)
    vi.advanceTimersByTime(1)
    const third = FakeSocket.last
    third?.open()
    expect(third?.sent[0]).toEqual({ op: 'subscribe', channels: [LIVE_CHANNEL] })
    expect(useDesk.getState().status).toBe('live')
    desk.close()
    third?.drop()
    vi.advanceTimersByTime(20_000)
    expect(FakeSocket.last).toBe(third) // closed on purpose: no new connection
  })

  it('connects again on request with one socket, although the old one reports its close later', () => {
    vi.useFakeTimers()
    const { desk, socket } = stream()
    desk.subscribe([LIVE_CHANNEL])
    socket.open()
    desk.close()
    desk.connect()
    const second = FakeSocket.last
    expect(second).not.toBe(socket)
    second?.open()
    socket.drop() // the browser tells about the close only now
    expect(useDesk.getState().status).toBe('live')
    socket.push(frame(1, 'snapshot')) // a late frame of the old socket
    expect(useDesk.getState().live).toBeNull()
    vi.advanceTimersByTime(20_000)
    expect(FakeSocket.last).toBe(second)
    expect(second?.sent.filter((message) => (message as { op: string }).op === 'ping')).toHaveLength(3)
    desk.close()
  })

  it('a request to connect replaces the wait for the next try', () => {
    vi.useFakeTimers()
    const { desk, socket } = stream()
    socket.open()
    socket.drop() // a new try is planned in 500 ms
    desk.close()
    desk.connect()
    const second = FakeSocket.last
    second?.open()
    vi.advanceTimersByTime(20_000)
    expect(FakeSocket.last).toBe(second)
    desk.close()
  })

  it('never leaves an open socket behind when connect is called twice', () => {
    const { desk, socket } = stream()
    socket.open()
    desk.connect()
    expect(FakeSocket.last).not.toBe(socket)
    expect(socket.readyState).toBe(3)
    desk.close()
  })

  it('measures latency with the clock of the server, from the names the server uses', () => {
    vi.useFakeTimers()
    vi.setSystemTime(100_000)
    const { desk, socket } = stream()
    socket.open()
    desk.subscribe([LIVE_CHANNEL])
    // eslint-disable-next-line id-length -- the backend's name for this key
    expect(socket.sent[0]).toEqual({ op: 'ping', t: 100_000 })
    vi.setSystemTime(100_040) // 40 ms there and back; the server's clock is 5 s ahead
    socket.push(pong(100_000, 105_020))
    for (let index = 1; index <= 20; index++)
      socket.push({ ...frame(index, index === 1 ? 'snapshot' : 'delta'), at: 105_010 })
    expect(useDesk.getState().stats).toMatchObject({ latencyMs: 30, latencyPercentile95: 30 })
    desk.close()
  })

  it('reports frame latency every 20 frames', () => {
    const { desk, socket } = stream()
    socket.open()
    desk.subscribe([LIVE_CHANNEL])
    socket.push(frame(1, 'snapshot'))
    for (let index = 2; index <= 20; index++) socket.push(frame(index, 'delta'))
    expect(useDesk.getState().stats.latencyMs).not.toBeNull()
    expect(useDesk.getState().stats.latencyPercentile95).not.toBeNull()
    desk.close()
  })

  it('reads JSON frames too, and logs a frame it cannot read', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { desk, socket } = stream()
    socket.open()
    desk.subscribe([LIVE_CHANNEL])
    socket.onmessage?.({ data: JSON.stringify(frame(1, 'snapshot')) })
    expect(useDesk.getState().live?.strategiesRunning).toBe(1)
    socket.onmessage?.({ data: '{not json' })
    expect(error).toHaveBeenCalledWith('desk stream decode failed', expect.any(String))
    desk.close()
  })
})
