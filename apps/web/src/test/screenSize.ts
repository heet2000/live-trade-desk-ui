import { vi } from 'vitest'

import type { ScreenSize } from '../shared/useScreenSize'

/** jsdom has no media queries: the page is as on a desktop until a test calls this. Ends with the test. */
export function onScreen(size: ScreenSize) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('760px') ? size === 'phone' : query.includes('1100px') && size !== 'desktop',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
}
