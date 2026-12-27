export interface MenuAt {
  x: number
  y: number
}

/** Where a menu opens below (or above, near the bottom) an element, kept inside the window. */
export function menuAt(el: Element, width = 260, height = 260, dx = 0): MenuAt {
  const r = el.getBoundingClientRect()
  const x = Math.max(8, Math.min(r.left + dx, window.innerWidth - width - 8))
  const below = r.bottom + 4
  const y = below + height > window.innerHeight ? Math.max(8, r.top - height - 4) : below
  return { x, y }
}
