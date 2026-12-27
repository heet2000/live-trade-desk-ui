import { describe, expect, it } from 'vitest'

import { ALL, EMPTY_TABS, fit, hide, move, reconcile, show } from './tabs'
import { instrument, trade } from '../../test/liveData'

const gold = instrument({ instrumentId: 'G', trades: [trade()] })
const silver = instrument({ instrumentId: 'S', trades: [trade({ tradeKey: 's1' })] })
const idle = instrument({ instrumentId: 'I', trades: [] })

describe('tab strip', () => {
  it('the first snapshot opens a tab for every instrument with trades', () => {
    const { state, opened } = reconcile(EMPTY_TABS, [gold, idle, silver], null)
    expect(state.tabs).toEqual(['G', 'S'])
    expect(opened).toEqual([])
  })

  it("an instrument's first trade adds a tab at the right end, even when it was hidden", () => {
    const s = { tabs: ['G'], hidden: ['S'], active: 'G' }
    const { state, opened } = reconcile(
      s,
      [gold, silver],
      new Map([
        ['G', 1],
        ['S', 0],
      ]),
    )
    expect(state).toEqual({ tabs: ['G', 'S'], hidden: [], active: 'G' })
    expect(opened).toEqual(['S'])
  })

  it('a hidden instrument stays hidden while its trades keep running', () => {
    const s = { tabs: ['G'], hidden: ['S'], active: ALL }
    const r = reconcile(
      s,
      [gold, silver],
      new Map([
        ['G', 1],
        ['S', 1],
      ]),
    )
    expect(r.state).toBe(s)
  })

  it('tabs stay when their last trade closes; unknown instruments go, and so does an unknown active tab', () => {
    const s = { tabs: ['G', 'X'], hidden: [], active: 'X' }
    const r = reconcile(s, [instrument({ instrumentId: 'G', trades: [] })], new Map([['G', 1]]))
    expect(r.state).toEqual({ tabs: ['G'], hidden: [], active: ALL })
  })

  it('a tab of an instrument with only a chart stays, also while the list of charts is not here yet', () => {
    const s = { tabs: ['G', 'NIFTY'], hidden: [], active: 'NIFTY' }
    const seen = new Map([['G', 1]])
    expect(reconcile(s, [gold], seen, null).state).toBe(s)
    expect(reconcile(s, [gold], seen, ['NIFTY']).state).toBe(s)
    expect(reconcile(s, [gold], seen, []).state).toEqual({ tabs: ['G'], hidden: [], active: ALL })
  })

  it('show, hide and move', () => {
    let s = show(EMPTY_TABS, 'G')
    expect(s).toEqual({ tabs: ['G'], hidden: [], active: 'G' })
    s = show(s, 'S')
    s = move(s, 'S', -1)
    expect(s.tabs).toEqual(['S', 'G'])
    expect(move(s, 'S', -1)).toBe(s)
    s = hide(s, ['S'])
    expect(s).toEqual({ tabs: ['G'], hidden: ['S'], active: 'G' })
    s = hide({ ...s, active: 'G' }, ['G'])
    expect(s.active).toBe(ALL)
    expect(show(s, ALL).active).toBe(ALL)
  })

  it('hiding the active tab activates its right neighbour', () => {
    expect(hide({ tabs: ['A', 'B', 'C'], hidden: [], active: 'B' }, ['B']).active).toBe('C')
    expect(hide({ tabs: ['A', 'B'], hidden: [], active: 'B' }, ['B']).active).toBe('A')
  })

  it('tabs shrink, then overflow into "more", keeping the active one visible', () => {
    expect(fit(['A', 'B'], 'A', 1000)).toMatchObject({ visible: ['A', 'B'], overflow: [], width: 216 })
    const r = fit(['A', 'B', 'C', 'D', 'E', 'F'], 'F', 700)
    expect(r.overflow.length).toBeGreaterThan(0)
    expect(r.visible).toContain('F')
    expect(r.visible.length + r.overflow.length).toBe(6)
  })
})
