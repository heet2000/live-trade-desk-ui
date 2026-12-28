import { useSyncExternalStore } from 'react'

export type ScreenSize = 'phone' | 'tablet' | 'desktop'

/** The same widths as in the stylesheets. */
const PHONE = '(max-width: 760px)'
const TABLET = '(max-width: 1100px)'
const has = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches

const size = (): ScreenSize => (has(PHONE) ? 'phone' : has(TABLET) ? 'tablet' : 'desktop')

function subscribe(onChange: () => void) {
  if (typeof matchMedia !== 'function') return () => undefined
  const queries = [matchMedia(PHONE), matchMedia(TABLET)]
  for (const query of queries) query.addEventListener('change', onChange)
  return () => {
    for (const query of queries) query.removeEventListener('change', onChange)
  }
}

/** For parts that are drawn in another way on a small screen. What only moves or shrinks belongs in the CSS. */
export const useScreenSize = () => useSyncExternalStore(subscribe, size)
