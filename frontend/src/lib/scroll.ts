export type ScrollAxis = 'x' | 'y'

export interface RevealOptions {
  /** the element that scrolls, defaults to the nearest scrollable ancestor */
  container?: HTMLElement | null
  /** space at the start covered by something sticky, such as a table header */
  startInset?: number
  /** centers an element that is out of view instead of moving it to the edge */
  center?: boolean
}

const scrollsOn = (el: HTMLElement, axis: ScrollAxis) => {
  const overflow =
    getComputedStyle(el)[axis === 'x' ? 'overflowX' : 'overflowY']
  return overflow === 'auto' || overflow === 'scroll'
}

const findScroller = (el: HTMLElement, axis: ScrollAxis) => {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (scrollsOn(node, axis)) return node
  }
  return null
}

/**
 * scrolls only the element's own scroll container; unlike scrollIntoView
 * it never shifts ancestors that clip with overflow hidden
 */
export const revealInScroller = (
  el: Element | null | undefined,
  axis: ScrollAxis = 'y',
  { container, startInset = 0, center = false }: RevealOptions = {},
) => {
  if (!(el instanceof HTMLElement)) return
  const scroller = container ?? findScroller(el, axis)
  if (!scroller) return

  const box = scroller.getBoundingClientRect()
  const item = el.getBoundingClientRect()
  const vertical = axis === 'y'

  const viewStart = (vertical ? box.top : box.left) + startInset
  const viewEnd = vertical ? box.bottom : box.right
  const itemStart = vertical ? item.top : item.left
  const itemEnd = vertical ? item.bottom : item.right

  let delta = 0
  if (itemStart < viewStart) delta = itemStart - viewStart
  else if (itemEnd > viewEnd) {
    delta = Math.min(itemEnd - viewEnd, itemStart - viewStart)
  }
  if (delta === 0) return
  if (center) delta = (itemStart + itemEnd - viewStart - viewEnd) / 2

  if (vertical) scroller.scrollTop += delta
  else scroller.scrollLeft += delta
}
