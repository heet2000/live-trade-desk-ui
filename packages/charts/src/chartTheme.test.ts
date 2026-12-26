import { afterEach, describe, expect, it } from 'vitest'

import { cssVar } from './chartTheme'

afterEach(() => {
  document.documentElement.style.removeProperty('--chart-test')
})

describe('chart colours', () => {
  it('resolves a token through a hidden element, so light-dark() tokens work on canvas', () => {
    document.documentElement.style.setProperty('--chart-test', 'rgb(1, 2, 3)')
    expect(cssVar('--chart-test')).toBe('rgb(1, 2, 3)')
    const probes = [...document.documentElement.children].filter(
      (el) => el instanceof HTMLSpanElement && el.style.display === 'none',
    )
    expect(probes).toHaveLength(1)
    // the probe is reused, not added again
    cssVar('--chart-test')
    expect(
      [...document.documentElement.children].filter(
        (el) => el instanceof HTMLSpanElement && el.style.display === 'none',
      ),
    ).toHaveLength(1)
  })
})
