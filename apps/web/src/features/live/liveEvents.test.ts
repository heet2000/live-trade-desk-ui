import { describe, expect, it } from 'vitest'

import { diff, openCounts } from './liveEvents'
import { instrument, snapshot, trade } from '../../test/liveData'

describe('snapshot events', () => {
  it('nothing on the first snapshot', () => {
    expect(diff(null, snapshot())).toEqual([])
  })

  it('a new trade is "opened", the first one in its instrument says so', () => {
    const before = snapshot([instrument({ trades: [] })])
    const after = snapshot([instrument({ trades: [trade({ tradeKey: 'n' })] })])
    const [liveEvent] = diff(before, after)
    expect(liveEvent).toMatchObject({ kind: 'opened', firstInInstrument: true })
    expect(liveEvent?.trade.tradeKey).toBe('n')
  })

  it('a trade that is gone is "closed", with its exit from closedToday', () => {
    const before = snapshot([instrument({ trades: [trade({ tradeKey: 'x' })] })])
    const exit = {
      tradeKey: 'x',
      strategyName: 'HAB',
      side: 'buy' as const,
      qty: 3,
      closedAt: '',
      reason: 'target' as const,
      pnl: 300,
    }
    const after = snapshot([instrument({ trades: [], closedToday: [exit] })])
    expect(diff(before, after)).toMatchObject([{ kind: 'closed', exit }])
  })

  it('a failed close is reported once', () => {
    const before = snapshot([instrument({ trades: [trade({ status: 'closing' })] })])
    const failed = snapshot([
      instrument({ trades: [trade({ status: 'close_failed', statusMessage: 'Engine offline' })] }),
    ])
    expect(diff(before, failed)).toMatchObject([{ kind: 'failed' }])
    expect(diff(failed, failed)).toEqual([])
  })

  it('counts open trades per instrument', () => {
    expect(openCounts(snapshot())).toEqual(new Map([['MCX-GOLDPETAL', 1]]))
  })
})
