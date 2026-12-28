export interface MenuAt {
  x: number
  y: number
}

/** Where a menu opens below (or above, near the bottom) an element, kept inside the window. */
export function menuAt(element: Element, width = 260, height = 260, offsetX = 0): MenuAt {
  const rect = element.getBoundingClientRect()
  const x = Math.max(8, Math.min(rect.left + offsetX, window.innerWidth - width - 8))
  const below = rect.bottom + 4
  const y = below + height > window.innerHeight ? Math.max(8, rect.top - height - 4) : below
  return { x, y }
}
