import { describe, expect, it } from 'vitest'

import { tick } from '../../test/liveData'
import { feedState } from './feedState'

const now = Date.parse('2026-12-24T05:00:00Z')
const state = (over: Partial<Parameters<typeof feedState>[0]> = {}) =>
  feedState({ stale: false, connected: true, tick: tick(0, 9820), lastTickAt: null, now, ...over })

describe('the state of the prices beside the tabs', () => {
  it('says how old the newest price is', () => {
    expect(state()).toEqual({ tone: 'positive', text: 'Live, 0 s ago' })
    expect(state({ tick: tick(-90_000, 9820) }).text).toBe('Live, 90 s ago')
    expect(state({ tick: tick(-10 * 60_000, 9820) })).toEqual({
      tone: 'muted',
      text: 'Last price 10 min ago',
    })
    expect(state({ tick: undefined, lastTickAt: '2026-12-24T02:00:00Z' }).text).toBe('Last price 3 h ago')
    expect(state({ tick: undefined }).text).toBe('No price yet')
  })

  it('never shows a green dot for prices that stopped or a page that is not connected', () => {
    expect(state({ stale: true })).toEqual({ tone: 'warn', text: 'Prices stopped' })
    expect(state({ connected: false })).toEqual({ tone: 'muted', text: 'Connecting…' })
  })

  it('does not say live once the market is closed, though the broker sends the last price again', () => {
    expect(state({ tick: tick(0, 9820, { marketOpen: false }) }).text).toBe('Feed is on')
  })
})
