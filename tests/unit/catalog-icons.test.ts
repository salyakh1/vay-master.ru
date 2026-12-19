import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATALOG_ICON_ROWS, iconFor, iconResolution } from '@/lib/catalog-icons'

describe('catalog icons', () => {
  it('maps the home AC install path to AirVent and auto climate to Car-Snowflake', () => {
    expect(iconFor(['Пром-альпинизм', 'Монтаж на высоте', 'Установка кондиционеров'])).toBe('AirVent')
    expect(iconFor(['Автосервис', 'Кондиционер и климат'])).toBe('Car-Snowflake')
    expect(iconResolution(['Пром-альпинизм', 'Монтаж на высоте', 'Установка кондиционеров']).exact).toBe(true)
  })

  it('keeps every mapped icon file on disk', () => {
    const missing = Array.from(new Set(CATALOG_ICON_ROWS.map((row) => row.icon))).filter(
      (icon) => !existsSync(join(process.cwd(), 'public', 'vm-icons', `${icon}.svg`))
    )
    expect(missing).toEqual([])
  })
})