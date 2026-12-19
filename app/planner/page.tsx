'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { supabase } from '@/lib/supabase'
import PlannerSinglePage from '@/components/planner/PlannerSinglePage'
import Navbar from '@/components/Navbar'
import { buildCalcLines, plannerAreas, type BrickSize } from '@/components/planner/planner-calculations'
import {
  MATS_BY_SURFACE,
  SURFACES_BY_OBJECT,
  defaultEnabledSurfaces,
  defaultSelections,
  pricesFromSelections,
  DEFAULT_BRICK_SIZE,
  BRICK_PRESETS,
  findMatById,
  type ObjectTypeId,
  type SurfaceId,
  type SurfacePrices,
} from '@/components/planner/planner-ui-data'
import type { PlannerStep, RecommendedMaster, RecommendedProduct } from '@/components/planner/planner-types'
import { clampMeters, defaultRoom, newRoomId, type PlannerRoom } from '@/components/planner/planner-rooms'
import {
  PLANNER_DRAFT_STORAGE_KEY,
  PLANNER_ORDER_STORAGE_KEY,
  buildEstimateShareText,
  buildOrderDraft,
} from '@/components/planner/planner-estimate'
import { loginUrl } from '@/lib/guest-access'

export default function PlannerPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()

  const [step, setStep] = useState<PlannerStep>(0)
  const [objectType, setObjectType] = useState<ObjectTypeId>('room')
  const [activeSurface, setActiveSurface] = useState<SurfaceId>('floor')
  const [enabledSurfaces, setEnabledSurfaces] = useState(defaultEnabledSurfaces('room'))
  const [selections, setSelections] = useState<Partial<Record<SurfaceId, string>>>(defaultSelections('room'))
  const [surfacePrices, setSurfacePrices] = useState<SurfacePrices>(() =>
    pricesFromSelections(defaultSelections('room'))
  )
  const [brickSize, setBrickSize] = useState<BrickSize>(DEFAULT_BRICK_SIZE)
  const [savedHint, setSavedHint] = useState(false)
  const [shareHint, setShareHint] = useState<string | null>(null)
  const [floorThick, setFloorThick] = useState(5)
  const [wallThick, setWallThick] = useState(1.5)
  const [wallHeight, setWallHeight] = useState(2.7)
  const [roomLength, setRoomLength] = useState(4)
  const [roomWidth, setRoomWidth] = useState(3)
  const [rooms, setRooms] = useState<PlannerRoom[]>([defaultRoom()])
  const [floors, setFloors] = useState(1)
  const [doors, setDoors] = useState(1)
  const [windows, setWindows] = useState(1)
  const [reservePercent, setReservePercent] = useState(10)

  const [recommendedMasters, setRecommendedMasters] = useState<RecommendedMaster[]>([])
  const [recommendedProducts, setRecommendedProducts] = useState<RecommendedProduct[]>([])
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)

  const searchWords = useMemo(() => {
    const keys: string[] = []
    for (const surface of SURFACES_BY_OBJECT[objectType]) {
      if (!enabledSurfaces[surface]) continue
      const mat = findMatById(selections[surface] || '')
      if (mat) keys.push(...mat.keywords)
    }
    return Array.from(new Set(keys)).slice(0, 6)
  }, [objectType, enabledSurfaces, selections])

  useEffect(() => {
    if (step < 2 || searchWords.length === 0) {
      setRecommendedMasters([])
      setRecommendedProducts([])
      setRecommendationsLoading(false)
      return
    }

    let cancelled = false
    setRecommendationsLoading(true)
    const timer = window.setTimeout(() => {
      if (!cancelled) setRecommendationsLoading(false)
    }, 9000)

    const masterRequests = searchWords.slice(0, 4).map((word) =>
      fetch(`/api/search/masters?page=1&limit=8&q=${encodeURIComponent(word)}&unbounded=1`)
        .then((r) => (r.ok ? r.json() : { masters: [] }))
        .catch(() => ({ masters: [] }))
    )

    const productFilter = searchWords.map((word) => `name.ilike.%${word}%`).join(',')

    Promise.all([
      Promise.all(masterRequests),
      supabase
        .from('products')
        .select('id, name, price, images')
        .eq('in_stock', true)
        .or(productFilter)
        .limit(12)
        .then(({ data, error }) => (error ? [] : data || [])),
    ])
      .then(([masterGroups, products]) => {
        if (cancelled) return
        const byId = new Map<string, RecommendedMaster>()
        for (const group of masterGroups) {
          for (const master of (group.masters || []) as RecommendedMaster[]) {
            if (master?.id) byId.set(master.id, master)
          }
        }
        setRecommendedMasters(Array.from(byId.values()).slice(0, 12))
        setRecommendedProducts((products || []) as RecommendedProduct[])
      })
      .finally(() => {
        window.clearTimeout(timer)
        if (!cancelled) setRecommendationsLoading(false)
      })

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [searchWords, step])

  const areas = useMemo(
    () =>
      plannerAreas({
        objectType,
        length: roomLength,
        width: roomWidth,
        rooms,
        wallHeight,
        floors,
        doors,
        windows,
      }),
    [objectType, roomLength, roomWidth, rooms, wallHeight, floors, doors, windows]
  )

  const calcLines = useMemo(
    () =>
      buildCalcLines({
        objectType,
        enabledSurfaces,
        selections,
        matsBySurface: MATS_BY_SURFACE,
        areas: {
          floor: areas.floor,
          walls: areas.walls,
          ceiling: areas.ceiling,
          perimeter: areas.perimeter,
          roof: areas.roof,
        },
        wallHeight,
        floorThick,
        wallThick,
        brickSize,
        wastePercent: reservePercent,
        surfacePrices,
      }),
    [
      objectType,
      enabledSurfaces,
      selections,
      areas,
      wallHeight,
      floorThick,
      wallThick,
      brickSize,
      reservePercent,
      surfacePrices,
    ]
  )

  const materialTotal = calcLines.reduce((s, l) => s + l.materialTotal, 0)
  const workTotalCalc = calcLines.reduce((s, l) => s + l.workTotal, 0)
  const grandTotalCalc = materialTotal + workTotalCalc

  const persistDraft = (withHint: boolean) => {
    try {
      localStorage.setItem(
        PLANNER_DRAFT_STORAGE_KEY,
        JSON.stringify({
          wallHeight,
          objectType,
          selections,
          surfacePrices,
          enabledSurfaces,
          floorThick,
          wallThick,
          brickSize,
          reservePercent,
          roomLength,
          roomWidth,
          rooms,
          floors,
          doors,
          windows,
          step,
        })
      )
      if (withHint) {
        setSavedHint(true)
        window.setTimeout(() => setSavedHint(false), 2500)
      }
    } catch {
      /* private mode */
    }
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PLANNER_DRAFT_STORAGE_KEY)
      if (!raw) return
      const data = JSON.parse(raw) as Record<string, unknown>
      if (typeof data.wallHeight === 'number') setWallHeight(data.wallHeight)
      if (data.objectType) {
        setObjectType(data.objectType as ObjectTypeId)
        setActiveSurface(SURFACES_BY_OBJECT[data.objectType as ObjectTypeId][0])
      }
      if (data.selections) setSelections(data.selections as Partial<Record<SurfaceId, string>>)
      if (data.surfacePrices) setSurfacePrices(data.surfacePrices as SurfacePrices)
      if (data.enabledSurfaces) setEnabledSurfaces(data.enabledSurfaces as Record<SurfaceId, boolean>)
      if (typeof data.floorThick === 'number') setFloorThick(data.floorThick)
      if (typeof data.wallThick === 'number') setWallThick(data.wallThick)
      if (data.brickSize) setBrickSize(data.brickSize as BrickSize)
      if (typeof data.reservePercent === 'number') setReservePercent(data.reservePercent)
      if (typeof data.roomLength === 'number') setRoomLength(data.roomLength)
      if (typeof data.roomWidth === 'number') setRoomWidth(data.roomWidth)
      if (Array.isArray(data.rooms) && data.rooms.length) setRooms(data.rooms as PlannerRoom[])
      if (typeof data.floors === 'number') setFloors(data.floors)
      if (typeof data.doors === 'number') setDoors(data.doors)
      if (typeof data.windows === 'number') setWindows(data.windows)
      if (data.step === 0 || data.step === 1 || data.step === 2 || data.step === 3) setStep(data.step)
    } catch {
      /* ignore broken draft */
    }
  }, [])

  const handleObjectType = (t: ObjectTypeId) => {
    const sel = defaultSelections(t)
    setObjectType(t)
    setEnabledSurfaces(defaultEnabledSurfaces(t))
    setSelections(sel)
    setSurfacePrices(pricesFromSelections(sel))
    setActiveSurface(SURFACES_BY_OBJECT[t][0])
    if (t === 'apartment' && rooms.length === 0) setRooms([defaultRoom()])
  }

  const handleSelectMaterial = (surface: SurfaceId, matId: string) => {
    setSelections((prev) => ({ ...prev, [surface]: matId }))
    const mat = findMatById(matId)
    if (mat) {
      setSurfacePrices((prev) => ({
        ...prev,
        [surface]: { material: mat.materialPrice, work: mat.workPrice },
      }))
    }
    const preset = BRICK_PRESETS[matId]
    if (preset) setBrickSize((prev) => ({ ...prev, ...preset }))
  }

  const shareText = useMemo(
    () =>
      buildEstimateShareText({
        objectType,
        floorArea: areas.floor,
        wallArea: areas.walls,
        ceilingArea: areas.ceiling,
        perimeter: areas.perimeter,
        wallHeight,
        calcLines,
        materialTotal,
        workTotal: workTotalCalc,
        grandTotal: grandTotalCalc,
      }),
    [objectType, areas, wallHeight, calcLines, materialTotal, workTotalCalc, grandTotalCalc]
  )

  const handleShare = async () => {
    persistDraft(false)
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Смета VayMaster', text: shareText })
        return
      }
      await navigator.clipboard.writeText(shareText)
      setShareHint('Смета скопирована')
      window.setTimeout(() => setShareHint(null), 2500)
    } catch {
      try {
        await navigator.clipboard.writeText(shareText)
        setShareHint('Смета скопирована')
        window.setTimeout(() => setShareHint(null), 2500)
      } catch {
        setShareHint('Не удалось поделиться')
        window.setTimeout(() => setShareHint(null), 2500)
      }
    }
  }

  const handleCreateOrder = () => {
    persistDraft(false)
    const draft = buildOrderDraft({
      objectType,
      floorArea: areas.floor,
      wallHeight,
      calcLines,
      grandTotal: grandTotalCalc,
      shareText,
    })
    try {
      sessionStorage.setItem(PLANNER_ORDER_STORAGE_KEY, JSON.stringify(draft))
    } catch {
      /* ignore */
    }
    if (!user) {
      router.push(loginUrl('/orders/new'))
      return
    }
    router.push('/orders/new')
  }

  return (
    <>
      <Navbar />
      <PlannerSinglePage
        step={step}
        onStep={setStep}
        objectType={objectType}
        onObjectType={handleObjectType}
        roomLength={roomLength}
        roomWidth={roomWidth}
        onRoomLength={(n) => setRoomLength(clampMeters(n))}
        onRoomWidth={(n) => setRoomWidth(clampMeters(n))}
        rooms={rooms}
        onAddRoom={() =>
          setRooms((prev) => [...prev, { id: newRoomId(), name: `Комната ${prev.length + 1}`, length: 4, width: 3 }])
        }
        onUpdateRoom={(id, patch) =>
          setRooms((prev) =>
            prev.map((r) =>
              r.id === id
                ? {
                    ...r,
                    ...patch,
                    length: patch.length != null ? clampMeters(patch.length) : r.length,
                    width: patch.width != null ? clampMeters(patch.width) : r.width,
                  }
                : r
            )
          )
        }
        onRemoveRoom={(id) => setRooms((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== id)))}
        floors={floors}
        onFloors={(n) => setFloors(Math.min(4, Math.max(1, Math.round(n))))}
        doors={doors}
        windows={windows}
        onDoors={(n) => setDoors(Math.min(20, Math.max(0, Math.round(n))))}
        onWindows={(n) => setWindows(Math.min(30, Math.max(0, Math.round(n))))}
        hasBottomNav={Boolean(user) && !authLoading}
        onSave={() => persistDraft(true)}
        savedHint={savedHint}
        floorArea={areas.floor}
        wallArea={areas.walls}
        ceilingArea={areas.ceiling}
        perimeter={areas.perimeter}
        roofArea={areas.roof}
        wallHeight={wallHeight}
        onWallHeightChange={(h) => setWallHeight(clampMeters(h, 2, 6))}
        activeSurface={activeSurface}
        onActiveSurface={setActiveSurface}
        enabledSurfaces={enabledSurfaces}
        onToggleSurface={(s) => setEnabledSurfaces((prev) => ({ ...prev, [s]: !prev[s] }))}
        selections={selections}
        onSelectMaterial={handleSelectMaterial}
        brickSize={brickSize}
        onBrickSize={setBrickSize}
        wastePercent={reservePercent}
        onWastePercent={setReservePercent}
        floorThick={floorThick}
        wallThick={wallThick}
        onFloorThick={setFloorThick}
        onWallThick={setWallThick}
        surfacePrices={surfacePrices}
        onSurfacePriceChange={(surface, field, value) =>
          setSurfacePrices((prev) => ({
            ...prev,
            [surface]: {
              material: field === 'material' ? value : (prev[surface]?.material ?? 0),
              work: field === 'work' ? value : (prev[surface]?.work ?? 0),
            },
          }))
        }
        calcLines={calcLines}
        materialTotal={materialTotal}
        workTotal={workTotalCalc}
        grandTotal={grandTotalCalc}
        searchWords={searchWords}
        recommendedMasters={recommendedMasters}
        recommendedProducts={recommendedProducts}
        recommendationsLoading={recommendationsLoading}
        isGuest={!user}
        onCreateOrder={handleCreateOrder}
        onShare={handleShare}
        shareHint={shareHint}
      />
    </>
  )
}
