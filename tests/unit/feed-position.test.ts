import { describe, expect, it } from 'vitest'
import { captureMark, findAnchor, positionKey, restoreMark, scrollTarget } from '@/lib/feed-position'

const start = { key: 'portfolio-8', index: 1, offset: 140, scroll: 400 }

describe('feed position', () => {
  it('opens by key when product and portfolio numeric ids match', () => {
    expect(findAnchor(['product-8', 'portfolio-2', 'portfolio-8'], start)).toBe(2)
  })

  it('keeps a separate position key for each filter and mode', () => {
    const keys = new Set<string>()
    for (const filter of ['all', 'master', 'seller'] as const) {
      for (const mode of ['grid', 'stream'] as const) {
        keys.add(positionKey('recommended', filter, mode))
      }
    }
    keys.add(positionKey('following', 'seller', 'stream'))
    expect(keys.size).toBe(7)
  })

  it('falls back to the nearest index and clamps scroll', () => {
    expect(findAnchor(['product-8'], start)).toBe(0)
    expect(findAnchor([], start)).toBe(-1)
    expect(scrollTarget(30, 10, 150, 500)).toBe(0)
    expect(scrollTarget(550, 130, 50, 590)).toBe(590)
  })

  it('returns to the same offset from the container top', () => {
    const el = {
      getBoundingClientRect: () => ({ top: 170 }),
      focus() {},
    }
    const root = {
      scrollTop: 400,
      scrollHeight: 3000,
      clientHeight: 800,
      style: { scrollBehavior: '' },
      getBoundingClientRect: () => ({ top: 30 }),
    }
    const saved = captureMark(start.key, 1, el as unknown as HTMLElement, root as unknown as HTMLElement)
    expect(saved).toEqual(start)
    root.scrollTop = 0
    el.getBoundingClientRect = () => ({ top: 570 })
    expect(
      restoreMark(
        saved,
        ['portfolio-1', 'portfolio-8'],
        new Map([[start.key, el as unknown as HTMLElement]]),
        root as unknown as HTMLElement
      )
    ).toBe(true)
    expect(root.scrollTop).toBe(400)
  })
})
