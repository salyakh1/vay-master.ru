import type { MaterialOption, ObjectTypeId, SurfaceId } from './planner-ui-data'
import { roomsTotals, type PlannerRoom } from './planner-rooms'

const DOOR_AREA = 0.9 * 2.1
const WINDOW_AREA = 1.2 * 1.4

/** Площади для сметы: комнаты складываются, у дома этажи умножают пол и стены, проёмы вычитаются из стен. */
export function plannerAreas(input: {
  objectType: ObjectTypeId
  length: number
  width: number
  rooms: PlannerRoom[]
  wallHeight: number
  floors: number
  doors: number
  windows: number
}): { floor: number; walls: number; ceiling: number; perimeter: number; roof: number } {
  const levels = input.objectType === 'house' ? Math.max(1, Math.round(input.floors) || 1) : 1
  const box =
    input.objectType === 'apartment'
      ? roomsTotals(input.rooms)
      : {
          area: Math.max(0, input.length) * Math.max(0, input.width),
          perimeter: 2 * (Math.max(0, input.length) + Math.max(0, input.width)),
        }
  const openings =
    input.objectType === 'yard'
      ? 0
      : Math.max(0, input.doors) * DOOR_AREA + Math.max(0, input.windows) * WINDOW_AREA
  const floor = input.objectType === 'house' ? box.area * levels : box.area
  const walls =
    input.objectType === 'yard'
      ? 0
      : Math.max(0, box.perimeter * Math.max(0, input.wallHeight) * levels - openings)
  return {
    floor,
    walls,
    ceiling: input.objectType === 'yard' ? 0 : floor,
    perimeter: box.perimeter,
    roof: input.objectType === 'house' ? +(box.area * 1.2).toFixed(2) : 0,
  }
}

export type CalcLine = {
  id: string
  surface: SurfaceId
  label: string
  quantity: number
  unit: string
  materialPrice: number
  workPrice: number
  materialTotal: number
  workTotal: number
  note?: string
}

export type BrickSize = { l: number; h: number; w: number; joint: number }

export function bricksPerSqm(size: BrickSize): number {
  const faceL = (size.l + size.joint) / 1000
  const faceH = (size.h + size.joint) / 1000
  if (faceL <= 0 || faceH <= 0) return 0
  return 1 / (faceL * faceH)
}

export function calcQuantity(
  mat: MaterialOption,
  area: number,
  perimeter: number,
  wallHeight: number,
  floorThickCm: number,
  wallThickCm: number,
  brickSize?: BrickSize,
  wastePercent = 10
): { quantity: number; unit: string; note?: string } {
  const waste = 1 + wastePercent / 100

  if (mat.unit === 'm2') {
    return { quantity: +(area * waste).toFixed(1), unit: 'м²' }
  }

  if (mat.unit === 'm3') {
    const thickM = mat.surface === 'floor' ? floorThickCm / 100 : wallThickCm / 100
    return { quantity: +((area * thickM) * waste).toFixed(3), unit: 'м³' }
  }

  if (mat.unit === 'pcs' && mat.countMode === 'brick' && brickSize) {
    const perSqm = bricksPerSqm(brickSize)
    const count = Math.ceil(area * perSqm * waste)
    return {
      quantity: count,
      unit: 'шт',
      note: `≈ ${Math.round(perSqm)} шт/м² · ${brickSize.l}×${brickSize.h}×${brickSize.w} мм`,
    }
  }

  if (mat.unit === 'pcs' && mat.countMode === 'block' && brickSize) {
    const blockFace = ((brickSize.l + brickSize.joint) / 1000) * ((brickSize.h + brickSize.joint) / 1000)
    const count = blockFace > 0 ? Math.ceil((area / blockFace) * waste) : 0
    return {
      quantity: count,
      unit: 'шт',
      note: `блок ${brickSize.l}×${brickSize.h}×${brickSize.w} мм`,
    }
  }

  if (mat.unit === 'pcs') {
    return { quantity: Math.ceil(area * waste), unit: 'шт' }
  }

  if (mat.unit === 'lm') {
    return { quantity: +(perimeter * waste).toFixed(1), unit: 'п.м' }
  }

  return { quantity: +(area * waste).toFixed(1), unit: 'м²' }
}

export function buildCalcLines(input: {
  objectType: ObjectTypeId
  enabledSurfaces: Record<SurfaceId, boolean>
  selections: Partial<Record<SurfaceId, string>>
  matsBySurface: Record<SurfaceId, MaterialOption[]>
  areas: { floor: number; walls: number; ceiling: number; perimeter: number; roof?: number }
  wallHeight: number
  floorThick: number
  wallThick: number
  brickSize: BrickSize
  wastePercent: number
  surfacePrices: Partial<Record<SurfaceId, { material: number; work: number }>>
}): CalcLine[] {
  const lines: CalcLine[] = []
  const { areas, enabledSurfaces, selections, matsBySurface } = input

  const areaForSurface = (s: SurfaceId): number => {
    if (s === 'floor' || s === 'paving') return areas.floor
    if (s === 'walls' || s === 'facade') return areas.walls
    if (s === 'ceiling') return areas.ceiling
    if (s === 'roof') return areas.roof && areas.roof > 0 ? areas.roof : areas.floor
    return 0
  }

  ;(['floor', 'walls', 'ceiling', 'roof', 'facade', 'paving'] as SurfaceId[]).forEach((surface) => {
    if (!enabledSurfaces[surface]) return
    const matId = selections[surface]
    if (!matId) return
    const mat = matsBySurface[surface]?.find((m) => m.id === matId)
    if (!mat) return

    const area = areaForSurface(surface)
    if (area <= 0) return

    const { quantity, unit, note } = calcQuantity(
      mat,
      area,
      areas.perimeter,
      input.wallHeight,
      input.floorThick,
      input.wallThick,
      input.brickSize,
      input.wastePercent
    )

    const net = calcQuantity(
      mat,
      area,
      areas.perimeter,
      input.wallHeight,
      input.floorThick,
      input.wallThick,
      input.brickSize,
      0
    )
    const prices = input.surfacePrices[surface]
    const materialPrice = Math.max(0, prices?.material ?? 0)
    const workPrice = Math.max(0, prices?.work ?? 0)
    const wasteNote =
      input.wastePercent > 0 && quantity !== net.quantity
        ? `запас ${input.wastePercent}%: ${quantity} ${unit} материала`
        : ''
    const noteText = [note, wasteNote].filter(Boolean).join(' · ') || undefined

    lines.push({
      id: `${surface}-${mat.id}`,
      surface,
      label: `${mat.icon} ${mat.name}`,
      quantity: net.quantity,
      unit: net.unit,
      materialPrice,
      workPrice,
      materialTotal: Math.round(quantity * materialPrice),
      workTotal: Math.round(net.quantity * workPrice),
      note: noteText,
    })
  })

  return lines
}
