import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { components } from '@desk/api-client'
import { mockApi, reply } from '../../test/mockPage'
import { merge, syncDrawings } from './drawingSync'
import { savedDrawings, useDrawings, type Drawing } from './drawings'
import { useToast } from '../../shared/toastStore'

type AccountDrawings = components['schemas']['InstrumentDrawings']

const GOLD = 'MCX-GOLDPETAL'
const NIFTY = 'NSE-NIFTY50-INDEX'
const level = (id: string, price = 100): Drawing => ({
  ...{ id, tool: 'level', colour: 'info' },
  points: [{ time: 1_800_000_000, price }],
})
const names = (items: { id: string }[] = []) => items.map((drawing) => drawing.id)

/** The account's side, with the rules of the backend: a save must name the version it was made from. */
function account(rows: Record<string, AccountDrawings> = {}) {
  const server = { rows, answer: null as unknown, beforeSave: () => undefined as unknown }
  const save = (instrumentId: string) => (_url: string, init: RequestInit | undefined) => {
    if (server.answer) return server.answer
    server.beforeSave()
    const body = JSON.parse(init?.body as string) as components['schemas']['DrawingsIn']
    const now = server.rows[instrumentId]?.version ?? 0
    if (body.version !== now) return reply(409, { detail: { code: 'DRAWINGS_CHANGED', message: 'changed' } })
    return (server.rows[instrumentId] = { instrumentId, version: now + 1, items: body.items })
  }
  const calls = mockApi({
    'GET /api/v1/drawings': () => server.answer ?? Object.values(server.rows),
    [`PUT /api/v1/drawings/${GOLD}`]: save(GOLD),
    [`PUT /api/v1/drawings/${NIFTY}`]: save(NIFTY),
  })
  const saves = () => calls.filter((call) => call.method === 'PUT')
  return { server, calls, saves }
}
const inAccount = (items: AccountDrawings['items'], version = 1, instrumentId = GOLD) => ({
  [instrumentId]: { instrumentId, version, items },
})

const stops: (() => void)[] = []
const signIn = async (user = 'first') => {
  const stop = syncDrawings(user)
  stops.push(stop)
  await wait()
  return stop
}
const wait = (durationMs = 1_100) => vi.advanceTimersByTimeAsync(durationMs)
const draw = (items: Drawing[], instrumentId = GOLD) => {
  useDrawings.getState().put(instrumentId, items)
}
const shown = (instrumentId = GOLD) => names(useDrawings.getState().items[instrumentId])
/** Another browser: its own storage, the same account. */
const otherBrowser = () => {
  localStorage.clear()
  useDrawings.setState({ items: {}, kept: true })
}
const tabIs = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  otherBrowser()
  useToast.getState().dismiss()
})
afterEach(() => {
  stops.splice(0).forEach((stop) => {
    stop()
  })
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('merging two copies of the drawings', () => {
  const seen = [level('kept'), level('moved'), level('removed')]

  it.each([
    ['new on both sides', [], [level('mine')], [level('theirs')], ['theirs', 'mine']],
    ['removed here', seen, [level('kept'), level('moved')], seen, ['kept', 'moved']],
    ['removed there', seen, seen, [level('kept'), level('moved')], ['kept', 'moved']],
    ['removed here, changed there', seen, [], [level('moved', 5)], ['moved']],
    ['changed here, removed there', seen, [level('moved', 5)], [], ['moved']],
  ])('%s', (_what, before, mine, theirs, expected) => {
    expect(names(merge(before, mine, theirs))).toEqual(expected)
  })

  it('takes a move from the side that made it, and this browser’s one when both did', () => {
    expect(merge(seen, seen, [level('moved', 5)])[0]).toEqual(level('moved', 5))
    expect(merge([level('moved')], [level('moved', 7)], [level('moved')])).toEqual([level('moved', 7)])
    expect(merge([level('moved')], [level('moved', 7)], [level('moved', 5)])).toEqual([level('moved', 7)])
  })
})

describe('drawings in the account', () => {
  it('are there in another browser, with the ones drawn there added', async () => {
    const { server, saves } = account()
    draw([level('home')]) // drawn before there was a copy in the account
    const signOut = await signIn()
    expect(server.rows[GOLD]).toMatchObject({ version: 1, items: [level('home')] })
    signOut()

    otherBrowser()
    draw([level('work')])
    await signIn()
    expect(shown()).toEqual(['home', 'work'])
    expect(names(savedDrawings()[GOLD])).toEqual(['home', 'work'])
    expect(names(server.rows[GOLD]?.items)).toEqual(['home', 'work'])
    expect(saves()).toHaveLength(2)
  })

  it('saves a burst once, and asks for nothing while nothing is drawn', async () => {
    const { server, calls, saves } = account()
    await signIn()
    draw([level('one')])
    await wait(500)
    draw([level('one'), level('two')])
    await wait()
    expect(saves()).toHaveLength(1)
    expect(names(server.rows[GOLD]?.items)).toEqual(['one', 'two'])
    const asked = calls.length
    await wait(600_000)
    expect(calls).toHaveLength(asked)
  })

  it('a removed drawing stays removed on both sides', async () => {
    const { server } = account(inAccount([level('one'), level('two')]))
    await signIn()
    draw([level('two')])
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['two'])
    // the other device removes the last one
    server.rows[GOLD] = { instrumentId: GOLD, version: 3, items: [] }
    tabIs(false)
    await wait()
    expect(shown()).toEqual([])
  })

  it('merges and saves again when another device saved at the same moment', async () => {
    const { server, saves } = account()
    await signIn()
    server.beforeSave = () => {
      server.beforeSave = () => undefined
      Object.assign(server.rows, inAccount([level('phone')]))
    }
    draw([level('desk')])
    await wait()
    expect(saves()).toHaveLength(2)
    expect(names(server.rows[GOLD]?.items)).toEqual(['phone', 'desk'])
    expect(shown()).toEqual(['phone', 'desk'])
  })

  it('saves what was drawn while a slow save was on its way', async () => {
    const { server } = account()
    await signIn()
    server.answer = new Promise((resolve) => {
      setTimeout(() => {
        server.answer = null
        resolve([])
      }, 5_000)
    })
    draw([level('one')])
    await wait()
    draw([level('one'), level('two')])
    await wait(10_000)
    expect(names(server.rows[GOLD]?.items)).toEqual(['one', 'two'])
    expect(shown()).toEqual(['one', 'two'])
  })

  it('stops trying for a while when others save all the time', async () => {
    const { server, saves } = account()
    await signIn()
    server.beforeSave = () => {
      const version = (server.rows[GOLD]?.version ?? 0) + 1
      Object.assign(server.rows, inAccount([], version))
    }
    draw([level('desk')])
    await wait()
    expect(saves()).toHaveLength(3)
    server.beforeSave = () => undefined
    await wait(30_000)
    expect(names(server.rows[GOLD]?.items)).toEqual(['desk'])
  })

  it('saves later when the backend did not answer', async () => {
    const { server } = account()
    await signIn()
    server.answer = reply(503, { detail: 'down' })
    draw([level('one')])
    await wait()
    expect(server.rows[GOLD]).toBeUndefined()
    server.answer = null
    await wait(30_000)
    expect(names(server.rows[GOLD]?.items)).toEqual(['one'])
  })

  it('stay in the browser with a backend that cannot keep them, without asking again and again', async () => {
    const calls = mockApi({})
    draw([level('one')])
    await signIn()
    await wait(600_000)
    expect(calls).toHaveLength(1)
    expect(names(savedDrawings()[GOLD])).toEqual(['one'])
    expect(useToast.getState().toast).toBeNull()
  })

  it('says once that the account cannot take them, and still saves the other instruments', async () => {
    const { server } = account()
    const tell = vi.spyOn(useToast.getState(), 'tell')
    mockApi({
      'GET /api/v1/drawings': [],
      [`PUT /api/v1/drawings/${GOLD}`]: reply(422, { detail: 'too many' }),
      [`PUT /api/v1/drawings/${NIFTY}`]: (_url: string, init: RequestInit | undefined) =>
        (server.rows[NIFTY] = {
          ...{ instrumentId: NIFTY, version: 1 },
          items: (JSON.parse(init?.body as string) as AccountDrawings).items,
        }),
    })
    draw([level('gold')])
    draw([level('nifty')], NIFTY)
    await signIn()
    draw([level('gold'), level('more')])
    await wait()
    expect(tell).toHaveBeenCalledTimes(1)
    expect(names(server.rows[NIFTY]?.items)).toEqual(['nifty'])
    expect(shown()).toEqual(['gold', 'more'])
  })

  it('a hidden tab saves nothing, and looks again when it is shown', async () => {
    const { server, saves } = account()
    await signIn()
    tabIs(true)
    draw([level('one')])
    await wait(60_000)
    expect(saves()).toHaveLength(0)
    tabIs(false)
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['one'])
  })

  it('never takes a drawing of another tab for a removed one', async () => {
    const { server } = account(inAccount([level('one')]))
    await signIn()
    // the other tab drew and saved; its message has not reached this tab
    const both = [level('one'), level('two')]
    localStorage.setItem(`desk.live.drawings.${GOLD}`, JSON.stringify(both))
    localStorage.setItem(
      `desk.live.drawingsSaved.${GOLD}`,
      JSON.stringify({ user: 'first', version: 2, items: both }),
    )
    Object.assign(server.rows, inAccount(both, 2))
    tabIs(false)
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['one', 'two'])
    expect(shown()).toEqual(['one', 'two'])
  })

  it('an older database that came back removes nothing', async () => {
    const { server } = account(inAccount([level('one'), level('two')], 7))
    const signOut = await signIn()
    signOut()
    Object.assign(server.rows, inAccount([level('one')], 3))
    await signIn()
    expect(names(server.rows[GOLD]?.items)).toEqual(['one', 'two'])
  })

  it('another account does not get, and does not remove, what the first one saved', async () => {
    const first = account(inAccount([level('saved')]))
    let signOut = await signIn('first')
    signOut()
    draw([level('saved'), level('loose')]) // drawn, but never saved
    const second = account(inAccount([level('own')]))
    signOut = await signIn('second')
    expect(names(second.server.rows[GOLD]?.items)).toEqual(['own', 'loose'])
    signOut()
    account(first.server.rows)
    await signIn('first')
    expect(shown()).toEqual(['saved'])
  })

  it('keeps a drawing in the account that only a newer version of this app knows', async () => {
    const spiral = { ...level('spiral'), tool: 'spiral' }
    const { server } = account(inAccount([spiral]))
    await signIn()
    expect(shown()).toEqual([])
    draw([level('one')])
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['spiral', 'one'])
  })

  it('still saves when this browser has no room, and broken copies count as none', async () => {
    localStorage.setItem(`desk.live.drawingsSaved.${GOLD}`, '{"user":"first","version":1,"items":[null]}')
    localStorage.setItem(`desk.live.drawingsSaved.${NIFTY}`, '{broken')
    const { server } = account({ ...inAccount([level('one')]), ...inAccount([level('two')], 1, NIFTY) })
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await signIn()
    draw([level('one'), level('three')])
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['one', 'three'])
    draw([level('three')])
    await wait()
    expect(names(server.rows[GOLD]?.items)).toEqual(['three'])
    expect(shown()).toEqual(['three'])
    expect(shown(NIFTY)).toEqual(['two'])
    full.mockRestore()
  })
})
