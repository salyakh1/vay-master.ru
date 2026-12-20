'use client'

import ProductSearch from './ProductSearch'
import { useCatalogReturn } from './useCatalogReturn'
import { productQuery, type SearchHit } from '@/lib/product-search'
import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { useEffect, useState, Suspense, useMemo, useRef, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/app/providers'
import ProductsLoading from './loading'
import { supabase, ProductCategory, ProductSubcategory, Order } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import CompactPageBanner from '@/components/CompactPageBanner'
import ProductGridCardCompact from '@/components/ProductGridCardCompact'
import {
  LayoutGrid,
  MapPin,
  SlidersHorizontal,
  X,
} from '@/components/icons'
import AuthRequiredModal from '@/components/AuthRequiredModal'
import { clearProductFilters, pickCategory, productParams, productSorts, readProductFilters,
  toggleSub, validPoint, type Point, type ProductFilters, type ProductSort } from '@/lib/product-filters'
import { useProductCatalog, type InitialCatalog } from './useProductCatalog'
import ProductFilterSheet from './ProductFilterSheet'
import './product-filters.css'
import { Story } from '@/lib/supabase'
import StoriesCircle from '@/components/StoriesCircle'
import dynamic from 'next/dynamic'
import { getProductCategoriesForSpecializations, getProductCategoriesForMasterSubcategorySlugs } from '@/lib/specialization-product-mapping'
import { ProductsScrollerSection } from '@/components/scrollers/ProductsScrollerSection'
import { MastersScrollerSection } from '@/components/scrollers/MastersScrollerSection'
import { useUserLocation } from '@/hooks/useUserLocation'
import RadiusSetupBanner from '@/components/RadiusSetupBanner'
const StoresMap = dynamic(() => import('@/components/StoresMap'), { ssr: false })

type ProductsContentProps = {
  initial?: InitialCatalog | null
  initialBanners?: import('@/lib/supabase').AdBanner[] | null
}

function ProductsContent({
  initial,
  initialBanners = null,
}: ProductsContentProps) {
  const { user } = useAuth()
  const searchParams = useSearchParams()
  const [searchQuery, setSearchQuery] = useState(productQuery(searchParams.get('q') || ''))
  const [applied, setApplied] = useState(() => readProductFilters(searchParams))
  const [point, setPoint] = useState<Point | null>(null)
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [productCategories, setProductCategories] = useState<ProductCategory[]>([])
  const [productSubcategories, setProductSubcategories] = useState<ProductSubcategory[]>([])
  const [showFilters, setShowFilters] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)

  const [stories, setStories] = useState<Story[]>([])
  const [storiesLoading, setStoriesLoading] = useState(false)
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid')
  const [showStoresMap, setShowStoresMap] = useState(false)
  const { lat, lng, radiusKm, radiusReady, locationReady } = useUserLocation()
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem('vm-products-point') || 'null')
      if (validPoint(saved)) setPoint(saved)
    } catch { /* Storage may be unavailable. */ }
  }, [])
  const origin = useMemo(() => {
    if (point) return point
    if (lat == null || lng == null) return null
    const pos = {lat, lng}
    return validPoint(pos) ? pos : null
  }, [point, lat, lng])
  const radius = applied.radius ?? (radiusReady ? radiusKm : null)
  const filters = useMemo(() => ({ ...applied, radius: radius && origin ? radius : 0 }), [applied, radius, origin])
  const { category: categoryId, city: cityFilter, sort: sortMode } = filters
  const { products, totalCount, loading, failed, loadingMore, hasMore, loadMore } =
    useProductCatalog(filters, productQuery(searchQuery), filters.radius ? origin : null, initial)
  const nearbyCenter = origin
  const userLat = origin?.lat ?? null
  const userLng = origin?.lng ?? null
  const userRadiusKm = filters.radius || undefined

  const pending = useRef<{ filters: ProductFilters; point?: Point } | null>(null)
  const commit = useCallback((next: ProductFilters, q: string, selectedPoint?: Point) => {
    setApplied(prev => productParams(prev, q).toString() === productParams(next, q).toString() ? prev : next)
    setSearchQuery(q)
    if (selectedPoint || !next.radius) {
      const value = next.radius && selectedPoint ? selectedPoint : null
      setPoint(value)
      try {
        if (value) sessionStorage.setItem('vm-products-point', JSON.stringify(value))
        else sessionStorage.removeItem('vm-products-point')
      } catch { /* Keep state in memory. */ }
    }
    const url = new URL(window.location.href)
    url.search = productParams(next, q, url.search).toString()
    if (url.protocol !== 'file:' && url.href !== window.location.href) window.history.replaceState(null, '', url.href)
  }, [])

  const openFilters = () => {
    if (!window.history.state?.vmProductDialog) {
      window.history.pushState({ ...window.history.state, vmProductDialog: true }, '', window.location.href)
    }
    setShowFilters(true)
  }
  const closeFilters = (next?: ProductFilters, selectedPoint?: Point) => {
    if (window.history.state?.vmProductDialog) {
      pending.current = next ? { filters: next, point: selectedPoint } : null
      window.history.back()
    } else {
      setShowFilters(false)
      if (next) commit(next, searchQuery, selectedPoint)
    }
  }
  useEffect(() => {
    const onBack = (e: PopStateEvent) => {
      setShowFilters(!!e.state?.vmProductDialog)
      const update = pending.current
      pending.current = null
      if (update) commit(update.filters, searchQuery, update.point)
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [commit, searchQuery])

  // Загружаем подкатегории мастера для рекомендаций «под ваши услуги»
  const [masterSubcategorySlugs, setMasterSubcategorySlugs] = useState<string[]>([])
  const [masterCategorySlugs, setMasterCategorySlugs] = useState<string[]>([])
  const [loadingSpecializations, setLoadingSpecializations] = useState(false)
  
  useEffect(() => {
    const loadMasterCategories = async () => {
      if (user?.role === 'master' && user.id) {
        setLoadingSpecializations(true)
        try {
          const { data, error } = await supabase
            .from('profile_subcategories')
            .select('subcategory:subcategories(id, slug, category:categories(id, slug))')
            .eq('profile_id', user.id)
          if (!error && data) {
            const subSlugs = (data as any[])
              .map((item) => item.subcategory?.slug)
              .filter(Boolean) as string[]
            const catSlugs = (data as any[])
              .map((item) => item.subcategory?.category?.slug)
              .filter(Boolean) as string[]
            setMasterSubcategorySlugs(Array.from(new Set(subSlugs)))
            setMasterCategorySlugs(Array.from(new Set(catSlugs)))
          } else {
            setMasterSubcategorySlugs([])
            setMasterCategorySlugs([])
          }
        } catch (error) {
          console.error('Error loading master categories:', error)
          setMasterSubcategorySlugs([])
          setMasterCategorySlugs([])
        } finally {
          setLoadingSpecializations(false)
        }
      } else {
        setMasterSubcategorySlugs([])
        setMasterCategorySlugs([])
        setLoadingSpecializations(false)
      }
    }
    loadMasterCategories()
  }, [user])

  const masterProductCategories = useMemo(() => {
    if (user?.role !== 'master' || (masterSubcategorySlugs.length === 0 && masterCategorySlugs.length === 0)) {
      return { categorySlugs: undefined, subcategorySlugs: undefined }
    }
    if (masterSubcategorySlugs.length > 0) {
      return getProductCategoriesForMasterSubcategorySlugs(masterSubcategorySlugs, masterCategorySlugs)
    }
    return getProductCategoriesForSpecializations(masterCategorySlugs)
  }, [user, masterSubcategorySlugs, masterCategorySlugs])

  const isMasterWithCategories = user?.role === 'master' &&
    !loadingSpecializations &&
    masterProductCategories.categorySlugs &&
    masterProductCategories.categorySlugs.length > 0

  // Загружаем заказы из города мастера
  const [cityOrders, setCityOrders] = useState<Order[]>([])
  const [loadingOrders, setLoadingOrders] = useState(false)

  useEffect(() => {
    const loadCityOrders = async () => {
      if (user?.role === 'master' && user.city) {
        setLoadingOrders(true)
        try {
          const { data, error } = await supabase
            .from('orders')
            .select(`
              id,
              client_id,
              title,
              description,
              category,
              location,
              city,
              budget,
              images,
              status,
              selected_master_id,
              created_at,
              updated_at,
              client:profiles!orders_client_id_fkey(id, full_name, avatar_url)
            `)
            .in('status', ['new', 'open'])
            .ilike('city', `%${user.city}%`)
            .order('created_at', { ascending: false })
            .limit(50)

          if (!error && data) {
            // Преобразуем client из массива в объект и перемешиваем заказы случайно
            const orders = (data as any[]).map((order: any) => {
              const client = Array.isArray(order.client) ? order.client[0] : order.client
              return {
                ...order,
                client: client || null,
              }
            })
            const shuffled = [...orders].sort(() => Math.random() - 0.5)
            console.log('[Orders] Loaded', shuffled.length, 'orders for city:', user.city)
            setCityOrders(shuffled as unknown as Order[])
          } else {
            console.log('[Orders] Error or no data:', error)
            setCityOrders([])
          }
        } catch (error) {
          console.error('Error loading city orders:', error)
          setCityOrders([])
        } finally {
          setLoadingOrders(false)
        }
      } else {
        setCityOrders([])
      }
    }
    loadCityOrders()
  }, [user])

  // Убираем редирект для неавторизованных - они могут видеть карточки товаров

  // Приоритет: категории для фильтра и список товаров (в другом useEffect). Истории — с задержкой.
  useEffect(() => {
    fetchCategories()
  }, [])

  useEffect(() => {
    const id = typeof requestIdleCallback !== 'undefined'
      ? requestIdleCallback(() => fetchStories(), { timeout: 1500 })
      : setTimeout(fetchStories, 1500)
    return () => {
      if (typeof cancelIdleCallback !== 'undefined') cancelIdleCallback(id as number)
      else clearTimeout(id as ReturnType<typeof setTimeout>)
    }
  }, [user?.id])

  const fetchCategories = async () => {
    setCatalogState('loading')
    try {
      const { data: categoriesData, error: categoriesError } = await supabase
        .from('product_categories')
        .select('*')
        .order('section', { ascending: true })
        .order('name', { ascending: true })
      if (categoriesError) throw categoriesError

      const { data: subcategoriesData, error: subcategoriesError } = await supabase
        .from('product_subcategories')
        .select('*')
        .order('name', { ascending: true })
      if (subcategoriesError) throw subcategoriesError

      console.log('Loaded product categories:', categoriesData?.length || 0)
      setProductCategories((categoriesData as ProductCategory[]) || [])
      setProductSubcategories((subcategoriesData as ProductSubcategory[]) || [])
      setCatalogState('ready')
    } catch (error) {
      console.error('Error fetching product categories:', error)
      setProductCategories([])
      setProductSubcategories([])
      setCatalogState('error')
    }
  }

  const fetchStories = async () => {
    try {
      console.log('fetchStories called for products page')
      setStoriesLoading(true)
      const params = new URLSearchParams({
        page: 'products',
        ...(user?.id && { currentUserId: user.id }),
      })
      console.log('Fetching stories with params:', params.toString())
      const response = await fetch(`/api/stories?${params.toString()}`)
      console.log('Response status:', response.status)
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to fetch stories')
      }
      const data = await response.json()
      console.log('Stories fetched:', data.stories?.length || 0, 'stories')
      setStories(data.stories || [])
    } catch (error) {
      console.error('Error fetching stories:', error)
      setStories([])
    } finally {
      setStoriesLoading(false)
    }
  }

  const chipCategories = productCategories.slice(0, 8)
  const selectedCategory = productCategories.find(cat => cat.id === categoryId)
  const tags: { text: string; next: ProductFilters }[] = []
  if (categoryId) tags.push({ text: selectedCategory?.name || 'Категория', next: pickCategory(filters, '') })
  for (const id of filters.subs) {
    const sub = productSubcategories.find(s => s.id === id)
    tags.push({ text: sub?.name || 'Подкатегория', next: toggleSub(filters, id) })
  }
  if (filters.city) tags.push({ text: filters.city, next: { ...filters, city: '' } })
  if (filters.radius) tags.push({ text: filters.radius + ' км', next: { ...filters, radius: 0 } })
  if (filters.min || filters.max) tags.push({
    text: [filters.min && 'от ' + filters.min, filters.max && 'до ' + filters.max].filter(Boolean).join(' ') + ' ₽',
    next: { ...filters, min: '', max: '' },
  })
  const filterCount = tags.length
  const remember = useCatalogReturn(products.length, loading || loadingMore || !!(radius && !origin && !locationReady), hasMore, loadMore)
  const typeQuery = (value: string) => {
    setSearchQuery(value)
    const url = new URL(window.location.href)
    const term = productQuery(value)
    if (term) url.searchParams.set('q', term)
    else url.searchParams.delete('q')
    if (url.protocol !== 'file:' && url.href !== location.href) window.history.replaceState(null, '', url.href)
  }
  const selectSuggestion = (item: SearchHit) => {
    if (item.type === 'category') commit({ ...filters, category: item.id, subs: [] }, '')
    if (item.type === 'subcategory' && item.category_id) {
      commit({ ...filters, category: item.category_id, subs: [item.id] }, '')
    }
  }

  const gridSkeleton = loading && products.length === 0

  return (
    <div onClickCapture={remember} className="min-h-screen bg-[#f2f2f7] max-w-lg mx-auto w-full pb-24">
      <Navbar />

      {/* Шапка каталога */}
      <div className="bg-white px-3.5 pt-2.5 pb-2.5 border-b border-[#f0f0f0]">
        <div className="flex gap-2 mb-2.5">
          <ProductSearch value={searchQuery} change={typeQuery} pick={selectSuggestion}
            categories={productCategories} subs={productSubcategories} products={products} />
          <button
            type="button"
            onClick={openFilters}
            className="pf-open"
            aria-label="Фильтры"
            aria-haspopup="dialog"
            aria-expanded={showFilters}
          >
            <SlidersHorizontal size={17} />
            Фильтры
            {filterCount > 0 && <b>{filterCount}</b>}
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          <button
            type="button"
            onClick={() => commit(pickCategory(filters, ''), searchQuery)}
            className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium border whitespace-nowrap ${
              !categoryId
                ? 'bg-[#fff1f2] border-brand-accent text-brand-accent font-bold'
                : 'bg-[#f5f5f7] border-[#eee] text-[#555]'
            }`}
          >
            <LayoutGrid size={16} className={!categoryId ? 'text-brand-accent' : 'text-slate-500'} aria-hidden />
            Все
          </button>
          {chipCategories.map((cat) => {
            const isSelected = categoryId === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => commit({ ...filters, category: cat.id, subs: [] }, searchQuery)}
                className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium border whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#fff1f2] border-brand-accent text-brand-accent font-bold'
                    : 'bg-[#f5f5f7] border-[#eee] text-[#555]'
                }`}
              >
                <ProductFilterIcon category={cat} size={16} className={isSelected ? 'text-brand-accent' : 'text-slate-500'} />
                {cat.name}
              </button>
            )
          })}
        </div>
        {!!tags.length && <div className="pf-applied">
          {tags.map(({text, next}, i) => <button type="button" className="pf-tag" key={i}
            aria-label={'Убрать ' + text} onClick={() => commit(next, searchQuery)}>
            <span>{text}</span><X size={14} /></button>)}
          <button className="pf-link" onClick={() => commit(clearProductFilters(), searchQuery)}>Сбросить</button>
        </div>}
      </div>

      <CompactPageBanner page="products" buttonLabel="Смотреть" initialBanners={initialBanners} />

      <RadiusSetupBanner visible={radiusReady && !radius && applied.radius == null} onSetup={openFilters} />

      {(stories.length > 0 ||
        (!!user && (user.role === 'master' || user.role === 'seller'))) && (
        <div className="bg-white border-b border-[#efefef] px-3 py-2.5">
          <StoriesCircle
            stories={stories}
            currentUser={user}
            showCreateButton
            onStoryCreated={fetchStories}
          />
        </div>
      )}

      {!!radius && !origin && <button type="button" className="pf-location" onClick={openFilters}>
        {locationReady ? 'Радиус не применён. Выберите точку на карте' : 'Определяем местоположение…'}
      </button>}
      <div className="pf-bar">
        <button type="button" onClick={openFilters}>
          <MapPin size={15} />{filters.radius ? filters.radius + ' км' : 'Радиус'}
        </button>
        <span aria-live="polite">Найдено <strong>{totalCount ?? '…'}</strong></span>
        <select aria-label="Сортировка товаров" value={sortMode}
          onChange={e => commit({ ...filters, sort: e.target.value as ProductSort }, searchQuery)}>
          {Object.entries(productSorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <ProductsScrollerSection
        title="Топ товары рядом"
        label="Рекомендуем"
        labelVariant="blue"
        lat={nearbyCenter?.lat ?? userLat}
        lng={nearbyCenter?.lng ?? userLng}
        radiusKm={userRadiusKm ?? 0}
        q={searchQuery || undefined}
        categorySlugs={
          !nearbyCenter && isMasterWithCategories
            ? masterProductCategories.categorySlugs
            : undefined
        }
        subcategorySlugs={
          !nearbyCenter && isMasterWithCategories
            ? masterProductCategories.subcategorySlugs
            : undefined
        }
        showRadius={false}
      />

      {gridSkeleton ? (
        <div className="px-3.5 py-2">
          <div className="h-3.5 w-24 bg-[#f2f2f7] rounded animate-pulse mb-3" />
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white rounded-[14px] border border-[#e5e5ea] overflow-hidden animate-pulse">
                <div className="h-[88px] bg-[#f2f2f7]" />
                <div className="p-2 space-y-2">
                  <div className="h-3 bg-[#f2f2f7] rounded w-full" />
                  <div className="h-4 bg-[#f2f2f7] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : products.length === 0 ? (
        <div className="pf-empty">
          <strong>{failed ? 'Не удалось загрузить товары' : 'Товары не найдены'}</strong>
          {failed ? <button onClick={loadMore}>Повторить загрузку</button> : <>
            <button onClick={openFilters}>Изменить фильтры</button>
            {!!filterCount && <button onClick={() => commit(clearProductFilters(), searchQuery)}>Сбросить фильтры</button>}
            {!!searchQuery && <button onClick={() => commit(filters, '')}>Очистить поиск</button>}
          </>}
        </div>
      ) : (
        <>
          <div className="text-[11px] font-bold text-[#1c1c1e] px-3.5 pt-2.5 pb-1.5 bg-white">
            {filterCount || searchQuery ? 'Результаты' : 'Все товары'} · {totalCount}
          </div>
          <div className="grid grid-cols-2 gap-2 px-3.5 py-2.5">
            {products.map((product) => (
              <ProductGridCardCompact key={product.id} product={product} />
            ))}
          </div>
          {failed && <div className="pf-empty" role="alert">Не удалось загрузить следующую страницу.
            <button onClick={loadMore}>Повторить</button></div>}
          {hasMore && (
            <div className="px-3.5 pb-3">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="w-full border-[1.5px] border-brand-accent rounded-xl py-2.5 text-center text-[13px] font-bold text-brand-accent disabled:opacity-50"
              >
                {loadingMore
                  ? 'Загрузка…'
                  : `Показать ещё товары (${Math.max(0, (totalCount ?? products.length) - products.length)} осталось)`}
              </button>
            </div>
          )}
          {loadingMore && <div className="text-center text-xs text-[#888] py-2">Загрузка…</div>}
        </>
      )}

      <div className="h-2 bg-[#f2f2f7]" aria-hidden />

      <MastersScrollerSection
        title="Мастера по этим материалам"
        label="Работают с этим"
        labelVariant="green"
        href="/search"
        lat={nearbyCenter?.lat ?? userLat}
        lng={nearbyCenter?.lng ?? userLng}
        radiusKm={userRadiusKm ?? 0}
        city={user?.city || cityFilter || undefined}
        showRadius={false}
      />

      <div className="h-2 bg-[#f2f2f7]" aria-hidden />

      {showFilters && <ProductFilterSheet
        applied={{ ...filters, radius: radius ?? 0 }}
        center={origin}
        query={searchQuery}
        categories={productCategories}
        subs={productSubcategories}
        catalogState={catalogState}
        retry={fetchCategories}
        close={closeFilters}
      />}

      {/* Stores Map Modal */}
      {showStoresMap && (
        <div className="fixed inset-0 z-[9999] bg-bg-primary flex flex-col">
          <div className="h-14 px-4 flex items-center justify-between border-b border-border-light/70 bg-bg-card">
            <h2 className="text-lg font-semibold">Карта магазинов</h2>
            <button
              onClick={() => setShowStoresMap(false)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              aria-label="Закрыть"
            >
              <X size={24} />
            </button>
          </div>
          <div className="flex-1 overflow-hidden">
            <StoresMap
              masterLocation={
                nearbyCenter
                  ? {
                      lat: nearbyCenter.lat,
                      lng: nearbyCenter.lng,
                      radiusKm: 10,
                    }
                  : null
              }
              className="h-full"
            />
          </div>
        </div>
      )}

      {/* Auth Required Modal */}
      <AuthRequiredModal 
        isOpen={showAuthModal} 
        onClose={() => setShowAuthModal(false)} 
        type="product"
      />

    </div>
  )
}

export default function ProductsClient(props: ProductsContentProps = {}) {
  return (
    <Suspense fallback={<ProductsLoading />}>
      <ProductsContent {...props} />
    </Suspense>
  )
}

