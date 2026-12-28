import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { onScreen } from '../test/screenSize'
import { useScreenSize, type ScreenSize } from './useScreenSize'

it.each<ScreenSize>(['phone', 'tablet', 'desktop'])('says that the page is on a %s', (size) => {
  onScreen(size)
  expect(renderHook(() => useScreenSize()).result.current).toBe(size)
})

it('is a desktop where the browser has no media queries', () => {
  expect(renderHook(() => useScreenSize()).result.current).toBe('desktop')
})

it('follows a window that gets narrower', () => {
  let narrow = false
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return narrow
    },
    addEventListener: (_name: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_name: string, listener: () => void) => listeners.delete(listener),
  }))
  const { result, unmount } = renderHook(() => useScreenSize())
  expect(result.current).toBe('desktop')
  act(() => {
    narrow = true
    for (const listener of listeners) listener()
  })
  expect(result.current).toBe('phone')
  unmount()
  expect(listeners.size).toBe(0)
})
