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
    const tabState = { tabs: ['G'], hidden: ['S'], active: 'G' }
    const { state, opened } = reconcile(
      tabState,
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
    const state = { tabs: ['G'], hidden: ['S'], active: ALL }
    const result = reconcile(
      state,
      [gold, silver],
      new Map([
        ['G', 1],
        ['S', 1],
      ]),
    )
    expect(result.state).toBe(state)
  })

  it('tabs stay when their last trade closes; unknown instruments go, and so does an unknown active tab', () => {
    const state = { tabs: ['G', 'X'], hidden: [], active: 'X' }
    const result = reconcile(state, [instrument({ instrumentId: 'G', trades: [] })], new Map([['G', 1]]))
    expect(result.state).toEqual({ tabs: ['G'], hidden: [], active: ALL })
  })

  it('a tab of an instrument with only a chart stays, also while the list of charts is not here yet', () => {
    const state = { tabs: ['G', 'NIFTY'], hidden: [], active: 'NIFTY' }
    const seen = new Map([['G', 1]])
    expect(reconcile(state, [gold], seen, null).state).toBe(state)
    expect(reconcile(state, [gold], seen, ['NIFTY']).state).toBe(state)
    expect(reconcile(state, [gold], seen, []).state).toEqual({ tabs: ['G'], hidden: [], active: ALL })
  })

  it('show, hide and move', () => {
    let state = show(EMPTY_TABS, 'G')
    expect(state).toEqual({ tabs: ['G'], hidden: [], active: 'G' })
    state = show(state, 'S')
    state = move(state, 'S', -1)
    expect(state.tabs).toEqual(['S', 'G'])
    expect(move(state, 'S', -1)).toBe(state)
    state = hide(state, ['S'])
    expect(state).toEqual({ tabs: ['G'], hidden: ['S'], active: 'G' })
    state = hide({ ...state, active: 'G' }, ['G'])
    expect(state.active).toBe(ALL)
    expect(show(state, ALL).active).toBe(ALL)
  })

  it('hiding the active tab activates its right neighbour', () => {
    expect(hide({ tabs: ['A', 'B', 'C'], hidden: [], active: 'B' }, ['B']).active).toBe('C')
    expect(hide({ tabs: ['A', 'B'], hidden: [], active: 'B' }, ['B']).active).toBe('A')
  })

  it('tabs shrink, then overflow into "more", keeping the active one visible', () => {
    expect(fit(['A', 'B'], 'A', 1000)).toMatchObject({ visible: ['A', 'B'], overflow: [], width: 216 })
    const layout = fit(['A', 'B', 'C', 'D', 'E', 'F'], 'F', 700)
    expect(layout.overflow.length).toBeGreaterThan(0)
    expect(layout.visible).toContain('F')
    expect(layout.visible.length + layout.overflow.length).toBe(6)
  })
})
