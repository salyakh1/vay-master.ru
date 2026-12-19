/** Position helpers for the recommendations grid and reader. Do not refetch or rank here. */
export type Mark = {
  key: string
  offset: number
  scroll: number
  index: number
}
export type FeedTab = 'following' | 'recommended'
export type FeedFilter = 'all' | 'master' | 'seller'

export const positionKey = (tab: FeedTab, filter: FeedFilter, mode: 'grid' | 'stream') =>
  [tab, filter, mode].join('/')

export function findAnchor(keys: readonly string[], mark: Mark): number {
  if (!keys.length) return -1
  const at = keys.indexOf(mark.key)
  return at !== -1 ? at : Math.max(0, Math.min(keys.length - 1, mark.index))
}

export function scrollTarget(
  currentScroll: number,
  actualOffset: number,
  desiredOffset: number,
  maximum: number
) {
  return Math.max(0, Math.min(Math.max(0, maximum), currentScroll + actualOffset - desiredOffset))
}

export function captureMark(
  key: string,
  index: number,
  tile: HTMLElement,
  container: HTMLElement | null
): Mark {
  return {
    key,
    index,
    scroll: container ? container.scrollTop : window.scrollY,
    offset: tile.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0),
  }
}

function scrollRoot(container: HTMLElement | null): HTMLElement | null {
  if (container) return container
  return (document.scrollingElement as HTMLElement | null) || document.documentElement
}

function applyScroll(container: HTMLElement | null, top: number) {
  if (container) {
    const previous = container.style.scrollBehavior
    container.style.scrollBehavior = 'auto'
    container.scrollTop = top
    container.style.scrollBehavior = previous
    return
  }
  const html = document.documentElement
  const body = document.body
  const previousHtml = html.style.scrollBehavior
  const previousBody = body.style.scrollBehavior
  html.style.scrollBehavior = 'auto'
  body.style.scrollBehavior = 'auto'
  html.scrollTop = top
  body.scrollTop = top
  html.style.scrollBehavior = previousHtml
  body.style.scrollBehavior = previousBody
}

/** Call after React commit. Pass the real scroll container, or null for the window. */
export function restoreMark(
  mark: Mark,
  orderedKeys: readonly string[],
  nodes: ReadonlyMap<string, HTMLElement>,
  container: HTMLElement | null,
  focus = true
) {
  const index = findAnchor(orderedKeys, mark)
  const node = index < 0 ? undefined : nodes.get(orderedKeys[index])
  const root = scrollRoot(container)
  if (!root) return false
  const scroll = container ? container.scrollTop : window.scrollY
  const max = root.scrollHeight - root.clientHeight
  const y = node
    ? scrollTarget(
        scroll,
        node.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0),
        mark.offset,
        max
      )
    : Math.min(mark.scroll, Math.max(0, max))
  applyScroll(container, y)
  if (node && focus) node.focus({ preventScroll: true })
  return !!node
}
