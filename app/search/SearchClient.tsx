'use client'

import { useEffect, useState, Suspense, useRef, useMemo, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/app/providers'
import SearchLoading from './loading'
import { supabase } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import CompactPageBanner from '@/components/CompactPageBanner'
import {
  ArrowLeft,
  ChevronDown,
  LayoutGrid,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from '@/components/icons'
import FilterIcon from '@/components/catalog/FilterIcon'
import { iconPathFromSuggestion } from '@/lib/catalog-icons'
import { MastersScrollerSection } from '@/components/scrollers/MastersScrollerSection'
import { ProductsScrollerSection } from '@/components/scrollers/ProductsScrollerSection'
import { MasterListCard, MasterListCardSkeleton } from '@/components/MasterListCard'
import dynamic from 'next/dynamic'
import { fetchMastersPage, LIST_PAGE_SIZE, type MasterScrollerItem } from '@/lib/scrollerApi'
import { useUserLocation } from '@/hooks/useUserLocation'
import type { AdBanner } from '@/lib/supabase'
import SearchStories from '@/components/search/SearchStories'
import RadiusSetupBanner from '@/components/RadiusSetupBanner'
import { getProductCategoriesForSpecializations, getProductCategoriesForMasterSubcategorySlugs, getProductCategoriesForCategorySlugs } from '@/lib/specialization-product-mapping'
import { trackFunnel } from '@/lib/track-funnel'
import { getSelectedServices } from '@/lib/master-card'
import { PROBLEM_EXAMPLES } from '@/lib/problem-query'
import type { SearchDomain } from '@/lib/search-intent'

const RadiusPickerModal = dynamic(() => import('@/components/RadiusPickerModal'), { ssr: false })

type CitySuggestion = {
  display_name: string
  lat: number
  lng: number
  address?: Record<string, string>
}

function pickCityLabel(result: CitySuggestion): string {
  const a = result.address || {}
  return (
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    a.county ||
    result.display_name.split(',')[0]?.trim() ||
    result.display_name
  )
}

export interface SearchContentProps {
  /** Баннеры с сервера для быстрого LCP (SSR). */
  initialBanners?: AdBanner[] | null
  /** Первая страница мастеров с сервера — чтобы HTML не был пустым. */
  initialMasters?: MasterScrollerItem[] | null
  initialTotal?: number
}

type SearchSuggestion = {
  id: string
  name: string
  type: string
  label?: string
  path?: string
  category_name?: string | null
  category_id?: string | null
  subcategory_id?: string | null
  service_id?: string | null
  domain?: string | null
}

function SearchContent({
  initialBanners = null,
  initialMasters = null,
  initialTotal = 0,
}: SearchContentProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestion[]>([])
  const [showSearchSuggestions, setShowSearchSuggestions] = useState(false)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [suggestionIndex, setSuggestionIndex] = useState(-1)
  const searchInputWrapperRef = useRef<HTMLDivElement>(null)
  const cityInputWrapperRef = useRef<HTMLDivElement>(null)
  const autocompleteAbortRef = useRef<AbortController | null>(null)
  const cityAutocompleteAbortRef = useRef<AbortController | null>(null)
  const listRequestSeq = useRef(0)
  const boundQueryRef = useRef(searchParams.get('q') || '')

  const { lat, lng, radiusKm, radiusConfigured, radiusReady, city: userLocCity, locationReady, setRadiusKm, setOrigin } = useUserLocation()
  const [showRadiusModal, setShowRadiusModal] = useState(false)
  const [listMasters, setListMasters] = useState<MasterScrollerItem[]>(() => initialMasters || [])
  const [listPage, setListPage] = useState(1)
  const [listTotal, setListTotal] = useState(() => initialTotal || initialMasters?.length || 0)
  const [listLoading, setListLoading] = useState(() => !(initialMasters && initialMasters.length > 0))
  const [listLoadingMore, setListLoadingMore] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [readyToSearch, setReadyToSearch] = useState(() => !!(initialMasters && initialMasters.length > 0))
  const ssrHydratedRef = useRef(!!(initialMasters && initialMasters.length > 0))
  const [cityFilter, setCityFilter] = useState<string>(() => searchParams.get('city') || '')
  const [citySuggestions, setCitySuggestions] = useState<CitySuggestion[]>([])
  const [showCitySuggestions, setShowCitySuggestions] = useState(false)
  const [loadingCitySuggestions, setLoadingCitySuggestions] = useState(false)
  const [tree, setTree] = useState<Array<{ id: string; name: string; slug: string; image_url?: string | null; sort_order: number; subcategories: Array<{ id: string; category_id: string; name: string; slug: string; image_url?: string | null; sort_order: number; services: Array<{ id: string; name: string; slug: string; sort_order: number }> }> }>>([])
  const [selectedCategory, setSelectedCategory] = useState<string>(() => searchParams.get('category') || '')
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(() => searchParams.get('subcategory') || '')
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() => {
    const s = searchParams.get('service') || ''
    return s ? s.split(',').map((id) => id.trim()).filter(Boolean) : []
  })
  const [selectedDomain, setSelectedDomain] = useState<SearchDomain | ''>(() => {
    const d = searchParams.get('domain')
    return d === 'home' || d === 'auto' || d === 'yard' ? d : ''
  })
  const [selectedServiceLabel, setSelectedServiceLabel] = useState<'' | { id: string; name: string }>('')
  const [clarifyNeeded, setClarifyNeeded] = useState(false)
  const [conflictNeeded, setConflictNeeded] = useState(false)
  const [emptyReason, setEmptyReason] = useState<'clarify' | 'no_masters' | 'no_match' | null>(null)
  const [matchedServiceIds, setMatchedServiceIds] = useState<string[]>([])
  const [showFiltersModal, setShowFiltersModal] = useState(false)
  const [filterStepMasters, setFilterStepMasters] = useState<'category' | 'subcategory' | 'service'>('category')
  const [draftCategory, setDraftCategory] = useState('')
  const [draftSubcategory, setDraftSubcategory] = useState('')
  const [draftServiceIds, setDraftServiceIds] = useState<string[]>([])
  const [draftCity, setDraftCity] = useState('')
  const [filterServiceQuery, setFilterServiceQuery] = useState('')
  const [categoriesForFilter, setCategoriesForFilter] = useState<Array<{ id: string; name: string; slug: string; image_url?: string | null; masters_count?: number }>>([])
  const searchParamsKey = searchParams.toString()
  const hasCoords = lat != null && lng != null
  const activeCity = cityFilter.trim()
  const hasActiveFilters =
    !!activeCity || !!selectedCategory || !!selectedSubcategory || selectedServiceIds.length > 0

  // Восстановление фильтров из URL (кнопка «назад» / прямой переход)
  useEffect(() => {
    setQuery(searchParams.get('q') || '')
    setSelectedCategory(searchParams.get('category') || '')
    setSelectedSubcategory(searchParams.get('subcategory') || '')
    const svc = searchParams.get('service') || ''
    setSelectedServiceIds(svc ? svc.split(',').map((id) => id.trim()).filter(Boolean) : [])
    setCityFilter(searchParams.get('city') || '')
    const domain = searchParams.get('domain')
    setSelectedDomain(domain === 'home' || domain === 'auto' || domain === 'yard' ? domain : '')
    const radiusFromUrl = Number(searchParams.get('radius'))
    if (Number.isFinite(radiusFromUrl) && radiusFromUrl > 0) setRadiusKm(radiusFromUrl)
  }, [searchParamsKey, searchParams, setRadiusKm])

  useEffect(() => {
    void trackFunnel('view_search')
  }, [])

  // Коротко ждём геолокацию, чтобы сразу отсортировать по расстоянию (без двойной загрузки)
  useEffect(() => {
    if (locationReady && radiusReady) {
      setReadyToSearch(true)
      return
    }
    if (ssrHydratedRef.current) {
      setReadyToSearch(true)
      return
    }
    const t = setTimeout(() => setReadyToSearch(true), 800)
    return () => clearTimeout(t)
  }, [locationReady, radiusReady])
  // Синхронизация фильтров в URL
  useEffect(() => {
    const params = new URLSearchParams()
    if (query.trim()) params.set('q', query.trim())
    if (selectedCategory) params.set('category', selectedCategory)
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory)
    if (selectedServiceIds.length > 0) params.set('service', selectedServiceIds.join(','))
    if (cityFilter.trim()) params.set('city', cityFilter.trim())
    if (selectedDomain) params.set('domain', selectedDomain)
    if (radiusKm != null && radiusKm > 0) params.set('radius', String(radiusKm))
    const next = params.toString()
    const current = searchParams.toString()
    if (next !== current) {
      router.replace(next ? `/search?${next}` : '/search', { scroll: false })
    }
  }, [query, selectedCategory, selectedSubcategory, selectedServiceIds, cityFilter, selectedDomain, radiusKm, router, searchParams])

  // Подсказки при вводе: 1 категория/подкатегория + 3 услуги (кровел → Кровельные работы + услуги)
  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setSearchSuggestions([])
      setShowSearchSuggestions(false)
      return
    }
    if (autocompleteAbortRef.current) autocompleteAbortRef.current.abort()
    const ctrl = new AbortController()
    autocompleteAbortRef.current = ctrl
    setLoadingSuggestions(true)
    const t = setTimeout(() => {
      const domainParam = selectedDomain ? `&domain=${encodeURIComponent(selectedDomain)}` : ''
      fetch(`/api/autocomplete?q=${encodeURIComponent(q)}&for=search${domainParam}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          if (ctrl.signal.aborted) return
          setSearchSuggestions(data.suggestions || [])
          setShowSearchSuggestions((data.suggestions?.length || 0) > 0)
          setSuggestionIndex(-1)
          setClarifyNeeded(!!data.clarify)
          setConflictNeeded(!!data.conflict)
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setSearchSuggestions([])
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoadingSuggestions(false)
        })
    }, 300)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [query, selectedDomain])

  // Подсказки городов при вводе в фильтре
  useEffect(() => {
    const q = (showFiltersModal ? draftCity : cityFilter).trim()
    if (q.length < 2) {
      setCitySuggestions([])
      setShowCitySuggestions(false)
      return
    }
    if (cityAutocompleteAbortRef.current) cityAutocompleteAbortRef.current.abort()
    const ctrl = new AbortController()
    cityAutocompleteAbortRef.current = ctrl
    setLoadingCitySuggestions(true)
    const t = setTimeout(() => {
      fetch(`/api/geocode/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((data) => {
          if (ctrl.signal.aborted) return
          const results = (data.results || []) as CitySuggestion[]
          setCitySuggestions(results)
          setShowCitySuggestions(results.length > 0)
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setCitySuggestions([])
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoadingCitySuggestions(false)
        })
    }, 350)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [cityFilter, draftCity, showFiltersModal])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (searchInputWrapperRef.current && !searchInputWrapperRef.current.contains(t)) {
        setShowSearchSuggestions(false)
      }
      if (cityInputWrapperRef.current && !cityInputWrapperRef.current.contains(t)) {
        setShowCitySuggestions(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  // Загружаем подкатегории мастера и получаем категории товаров для рекомендаций
  const [masterSubcategorySlugs, setMasterSubcategorySlugs] = useState<string[]>([])
  const [masterCategorySlugs, setMasterCategorySlugs] = useState<string[]>([])
  const [loadingMasterCategories, setLoadingMasterCategories] = useState(false)

  // Подкатегории мастера — сразу, чтобы «товары для задачи» не показывали чужой каталог
  useEffect(() => {
    if (user?.role !== 'master' || !user.id) {
      setMasterSubcategorySlugs([])
      setMasterCategorySlugs([])
      setLoadingMasterCategories(false)
      return
    }
    let cancelled = false
    setLoadingMasterCategories(true)
    void Promise.resolve(
      supabase
        .from('profile_subcategories')
        .select('subcategory:subcategories(id, slug, category:categories(id, slug))')
        .eq('profile_id', user.id)
    )
      .then(({ data, error }) => {
        if (cancelled) return
        if (!error && data) {
          const subSlugs = (data as any[])
            .map((item: any) => item.subcategory?.slug)
            .filter(Boolean) as string[]
          const catSlugs = (data as any[])
            .map((item: any) => item.subcategory?.category?.slug)
            .filter(Boolean) as string[]
          setMasterSubcategorySlugs(Array.from(new Set(subSlugs)))
          setMasterCategorySlugs(Array.from(new Set(catSlugs)))
        } else {
          setMasterSubcategorySlugs([])
          setMasterCategorySlugs([])
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMasterSubcategorySlugs([])
          setMasterCategorySlugs([])
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMasterCategories(false)
      })
    return () => {
      cancelled = true
    }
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
    !loadingMasterCategories &&
    masterProductCategories.categorySlugs &&
    masterProductCategories.categorySlugs.length > 0

  // Убираем редирект для неавторизованных - они могут видеть карточки мастеров

  // Прямой переход по ссылке с услугой тоже требует названия из каталога.
  const needsFilterTree = !showFiltersModal && !tree.length && !!(selectedSubcategory || selectedServiceIds.length)
  useEffect(() => {
    if (!showFiltersModal && !needsFilterTree) return
    const controller = new AbortController()
    const fetchReference = async () => {
      try {
        const [treeRes, countsRes] = await Promise.all([
          fetch('/api/master-categories/tree', { signal: controller.signal }).then((r) => r.json().catch(() => ({}))),
          showFiltersModal
            ? fetch('/api/master-categories/with-counts', { signal: controller.signal }).then((r) => r.json().catch(() => ({})))
            : null,
        ])
        if (controller.signal.aborted) return
        if (Array.isArray(treeRes?.tree)) setTree(treeRes.tree)
        if (Array.isArray(countsRes?.categories)) setCategoriesForFilter(countsRes.categories)
      } catch (error) {
        if (!controller.signal.aborted) console.error('Error fetching reference data:', error)
      }
    }
    void fetchReference()
    return () => controller.abort()
  }, [showFiltersModal, needsFilterTree])

  useEffect(() => {
    fetch('/api/master-categories/with-counts')
      .then((r) => r.json())
      .then((data) => setCategoriesForFilter(data?.categories || []))
      .catch(() => {})
  }, [])

  const loadList = useCallback(
    async (pageNum: number, reset: boolean) => {
      const seq = ++listRequestSeq.current
      if (reset) {
        setListLoading(true)
        setListError(null)
        setListMasters([])
      } else setListLoadingMore(true)
      try {
        const result = await fetchMastersPage({
          page: pageNum,
          limit: LIST_PAGE_SIZE,
          q: query.trim() || undefined,
          city: cityFilter.trim() || undefined,
          category: selectedCategory || undefined,
          subcategory: selectedSubcategory || undefined,
          service: selectedServiceIds.length > 0 ? selectedServiceIds.join(',') : undefined,
          domain: selectedDomain || undefined,
          lat,
          lng,
          radiusKm,
        })
        if (seq !== listRequestSeq.current) return
        if (reset) setListMasters(result.items)
        else setListMasters((prev) => [...prev, ...result.items])
        setListTotal(result.total)
        setListPage(pageNum)
        setClarifyNeeded(!!result.clarify)
        setConflictNeeded(!!result.conflict)
        setEmptyReason(result.emptyReason ?? null)
        setMatchedServiceIds(result.matchedServiceIds || selectedServiceIds)
      } catch (error) {
        if (seq !== listRequestSeq.current) return
        console.error('Error loading masters list:', error)
        if (reset) {
          setListMasters([])
          setListTotal(0)
          setListError('Не удалось загрузить мастеров. Проверьте соединение и попробуйте снова.')
        }
      } finally {
        if (seq === listRequestSeq.current) {
          setListLoading(false)
          setListLoadingMore(false)
        }
      }
    },
    [
      query,
      cityFilter,
      selectedCategory,
      selectedSubcategory,
      selectedServiceIds,
      selectedDomain,
      lat,
      lng,
      radiusKm,
    ]
  )

  useEffect(() => {
    if (showFiltersModal || !readyToSearch) return
    // Первая отрисовка уже с SSR — не дёргаем API, пока нет координат/смены фильтров
    if (ssrHydratedRef.current && !hasCoords && !query.trim()) {
      ssrHydratedRef.current = false
      return
    }
    void loadList(1, true)
  }, [showFiltersModal, readyToSearch, loadList, hasCoords, query])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setShowSearchSuggestions(false)
    void loadList(1, true)
  }

  const applySuggestion = (item: SearchSuggestion) => {
    if (item.type === 'clarify' && (item.domain === 'home' || item.domain === 'auto' || item.domain === 'yard')) {
      setSelectedDomain(item.domain)
      setShowSearchSuggestions(false)
      setSearchSuggestions([])
      setClarifyNeeded(false)
      return
    }
    const nextQuery = item.name
    boundQueryRef.current = nextQuery
    setQuery(nextQuery)
    setSelectedCategory(item.category_id || '')
    setSelectedSubcategory(item.subcategory_id || '')
    setSelectedServiceIds(item.service_id ? [item.service_id] : [])
    setSelectedServiceLabel(item.service_id ? { id: item.service_id, name: item.name } : '')
    if (item.domain === 'home' || item.domain === 'auto' || item.domain === 'yard') {
      setSelectedDomain(item.domain)
    }
    setShowSearchSuggestions(false)
    setSearchSuggestions([])
    setClarifyNeeded(false)
  }

  const clearSelectedService = () => {
    setSelectedServiceIds([])
    setSelectedServiceLabel('')
    setSelectedSubcategory('')
    boundQueryRef.current = ''
  }

  const openFilters = () => {
    setDraftCategory(selectedCategory)
    setDraftSubcategory(selectedSubcategory)
    setDraftServiceIds(selectedServiceIds)
    setDraftCity(cityFilter)
    setFilterServiceQuery('')
    if (selectedServiceIds.length > 0) setFilterStepMasters('service')
    else if (selectedSubcategory) setFilterStepMasters('service')
    else if (selectedCategory) setFilterStepMasters('subcategory')
    else setFilterStepMasters('category')
    setShowFiltersModal(true)
  }

  const applyDraftFilters = () => {
    setSelectedCategory(draftCategory)
    setSelectedSubcategory(draftSubcategory)
    setSelectedServiceIds(draftServiceIds)
    setCityFilter(draftCity)
    setShowFiltersModal(false)
  }

  // Убираем проверку авторизации - неавторизованные могут видеть карточки мастеров

  const selectedCategoryNode = tree.find((c) => c.id === selectedCategory)
  const draftCategoryNode = tree.find((c) => c.id === draftCategory)
  const subcategoriesForFilter = draftCategoryNode?.subcategories || []
  const selectedSubcategoryNode = tree.flatMap((c) => c.subcategories).find((s) => s.id === selectedSubcategory)
  const selectedServices = useMemo(() => getSelectedServices(tree, selectedServiceIds), [tree, selectedServiceIds])
  const serviceLabel = selectedServices.map((service) => service.name).join(' · ') || (
    selectedServiceIds.length === 1 && selectedServiceLabel && selectedServiceLabel.id === selectedServiceIds[0]
      ? selectedServiceLabel.name
      : ''
  )
  const branchLabel = selectedSubcategoryNode?.name || selectedCategoryNode?.name ||
    categoriesForFilter.find((c) => c.id === selectedCategory)?.name
  const isFiltered = !!(query.trim() || hasActiveFilters || selectedDomain)
  const draftSubcategoryNode = subcategoriesForFilter.find((s) => s.id === draftSubcategory)
  const servicesForFilter = draftSubcategoryNode?.services || []
  const filterServiceHits = useMemo(() => {
    const q = filterServiceQuery.trim().toLowerCase().replace(/ё/g, 'е')
    if (q.length < 2) return []
    const hits: Array<{ id: string; name: string; path: string; categoryId: string; subcategoryId: string }> = []
    for (const cat of tree) {
      for (const sub of cat.subcategories) {
        for (const svc of sub.services) {
          const hay = `${svc.name} ${sub.name} ${cat.name}`.toLowerCase().replace(/ё/g, 'е')
          if (hay.includes(q)) {
            hits.push({
              id: svc.id,
              name: svc.name,
              path: `${cat.name} → ${sub.name}`,
              categoryId: cat.id,
              subcategoryId: sub.id,
            })
          }
        }
      }
    }
    return hits.slice(0, 20)
  }, [filterServiceQuery, tree])

  // Категории/подкатегории товаров по выбранному фильтру (категория или подкатегория мастеров)
  const filterProductCategories = useMemo(() => {
    const categorySlug = selectedCategoryNode?.slug
    const subcategorySlug = selectedSubcategoryNode?.slug
    if (subcategorySlug && categorySlug) {
      return getProductCategoriesForMasterSubcategorySlugs([subcategorySlug], [categorySlug])
    }
    if (categorySlug) {
      return getProductCategoriesForCategorySlugs([categorySlug])
    }
    return null
  }, [selectedCategoryNode?.slug, selectedSubcategoryNode?.slug])

  const listRemaining = Math.max(0, listTotal - listMasters.length)
  const showListSkeleton = listLoading || (!readyToSearch && listMasters.length === 0)

  const productScrollerSlugs = useMemo(() => {
    if (filterProductCategories?.categorySlugs?.length) return filterProductCategories
    if (isMasterWithCategories) return masterProductCategories
    return undefined
  }, [filterProductCategories, isMasterWithCategories, masterProductCategories])

  const chipCategories = categoriesForFilter.slice(0, 6)

  const scrollerFilters = {
    q: query.trim() || undefined,
    city: cityFilter.trim() || undefined,
    category: selectedCategory || undefined,
    subcategory: selectedSubcategory || undefined,
    service: selectedServiceIds.length > 0 ? selectedServiceIds.join(',') : undefined,
    domain: selectedDomain || undefined,
    lat,
    lng,
    radiusKm,
    showRadius: false,
  }

  return (
    <div className="min-h-screen bg-[#f5f5f7] max-w-lg mx-auto w-full pb-24">
      <Navbar />

      {/* Шапка поиска */}
      <div className="bg-white px-3.5 pt-2.5 pb-2.5 border-b border-[#f0f0f0]">
        <div className="flex items-center gap-1 mb-2">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="grid place-items-center w-11 h-11 -ml-2 rounded-full text-[#191b21] hover:bg-[#f5f5f7]"
            aria-label="Назад"
          >
            <ArrowLeft size={22} />
          </button>
          <h1 className="text-[22px] font-bold tracking-tight text-[#191b21]">Мастера</h1>
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setSelectedCategory('')
                setSelectedSubcategory('')
                setSelectedServiceIds([])
                setSelectedServiceLabel('')
                setSelectedDomain('')
                setCityFilter('')
                boundQueryRef.current = ''
              }}
              className="ml-auto min-h-11 px-1 text-[13px] text-brand-accent font-semibold"
            >
              Очистить всё
            </button>
          )}
        </div>
        <form onSubmit={handleSearch} role="search" className="flex items-center gap-2 mb-2.5">
          <div className="relative flex-1 min-w-0" ref={searchInputWrapperRef}>
            <div className="flex min-h-12 items-center gap-2 bg-[#f5f5f7] rounded-xl px-3 py-2 border border-[#e5e5ea] focus-within:border-brand-accent">
              <Search className="text-slate-500 flex-shrink-0" size={19} aria-hidden />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  const next = e.target.value
                  setQuery(next)
                  if (boundQueryRef.current && next.trim() !== boundQueryRef.current.trim()) {
                    setSelectedServiceIds([])
                    setSelectedServiceLabel('')
                    setSelectedCategory('')
                    setSelectedSubcategory('')
                    boundQueryRef.current = ''
                  }
                }}
                onFocus={() => query.trim().length >= 2 && searchSuggestions.length > 0 && setShowSearchSuggestions(true)}
                onKeyDown={(e) => {
                  if (!showSearchSuggestions || searchSuggestions.length === 0) {
                    if (e.key === 'Escape') setShowSearchSuggestions(false)
                    return
                  }
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSuggestionIndex((prev) => (prev + 1) % searchSuggestions.length)
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSuggestionIndex((prev) => (prev <= 0 ? searchSuggestions.length - 1 : prev - 1))
                  } else if (e.key === 'Enter' && suggestionIndex >= 0) {
                    e.preventDefault()
                    applySuggestion(searchSuggestions[suggestionIndex])
                  } else if (e.key === 'Escape') {
                    setShowSearchSuggestions(false)
                  }
                }}
                aria-label="Поиск мастеров по услуге или проблеме"
                placeholder="Поиск услуг"
                enterKeyHint="search"
                className="flex-1 bg-transparent text-base text-[#111] placeholder:text-[#666c78] placeholder:text-sm outline-none min-w-0"
                autoComplete="off"
                role="combobox"
                aria-expanded={showSearchSuggestions}
                aria-controls="search-suggestions"
                aria-autocomplete="list"
              />
            </div>
            {showSearchSuggestions && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white rounded-lg border border-[#f0f0f0] shadow-md overflow-hidden">
                {loadingSuggestions ? (
                  <div className="px-3 py-2 text-xs text-[#888]">Загрузка…</div>
                ) : (
                  <ul id="search-suggestions" className="py-0.5 max-h-[260px] overflow-y-auto" role="listbox">
                    {searchSuggestions.map((item, index) => (
                      <li key={`${item.type}-${item.id}`}>
                        <button
                          type="button"
                          onClick={() => applySuggestion(item)}
                          className={`w-full text-left px-3 py-2 min-h-11 hover:bg-[#f5f5f7] ${
                            suggestionIndex === index ? 'bg-[#f5f5f7]' : ''
                          }`}
                        >
                          <span className="flex items-start gap-2 min-w-0">
                            {(item.type === 'category' || item.type === 'subcategory' || item.type === 'service') && (
                              <FilterIcon path={iconPathFromSuggestion(item)} size={16} className="text-slate-500 mt-0.5" />
                            )}
                            <span className="min-w-0">
                              <span className="block text-sm font-medium text-[#111]">{item.name}</span>
                              <span className="block text-xs text-slate-600">{item.path || item.label || item.category_name || ''}</span>
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={openFilters}
            className={`flex-shrink-0 inline-flex min-h-12 items-center gap-1.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold border ${
              hasActiveFilters
                ? 'bg-[#fff1f2] border-brand-accent text-brand-accent'
                : 'bg-white border-[#dedee5] text-[#272934]'
            }`}
          >
            <SlidersHorizontal size={17} aria-hidden />
            Фильтр{hasActiveFilters && <span className="sr-only"> применён</span>}
          </button>
        </form>

        {selectedServiceIds.length > 0 ? (
          <div className="flex items-center gap-2 mb-2 rounded-xl pl-3 bg-[#fff3f2] text-brand-accent">
            <FilterIcon
              path={selectedServices[0]?.path || [
                selectedCategoryNode?.name || '',
                selectedSubcategoryNode?.name || '',
                serviceLabel,
              ].filter(Boolean)}
              size={17}
              className="shrink-0"
            />
            <span className="flex-1 min-w-0 py-2 text-[13px] font-semibold [overflow-wrap:anywhere]">
              {serviceLabel || (selectedServiceIds.length === 1 ? 'Выбрана услуга' : `Выбрано услуг: ${selectedServiceIds.length}`)}
            </span>
            <button
              type="button"
              onClick={clearSelectedService}
              className="grid place-items-center w-11 h-11 shrink-0 rounded-xl"
              aria-label="Сбросить выбор услуг и подкатегории"
            >
              <X size={18} />
            </button>
          </div>
        ) : branchLabel ? (
          <p className="mb-2 text-[13px] font-semibold text-brand-accent [overflow-wrap:anywhere]">{branchLabel}</p>
        ) : null}

        {(clarifyNeeded || conflictNeeded) && (
          <div className="mb-2">
            <p className="text-[14px] font-semibold text-[#111] mb-1.5">
              {conflictNeeded ? 'Запрос и фильтр указывают на разные объекты. Измените фильтр или уточните место.' : 'Где нужен мастер?'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDomain('home')}
                className={`rounded-full px-3 py-2 min-h-11 text-[13px] font-medium border ${
                  selectedDomain === 'home' ? 'bg-[#fff1f2] border-brand-accent text-brand-accent' : 'bg-white border-[#eee] text-[#555]'
                }`}
              >
                Дома или в офисе
              </button>
              <button
                type="button"
                onClick={() => setSelectedDomain('auto')}
                className={`rounded-full px-3 py-2 min-h-11 text-[13px] font-medium border ${
                  selectedDomain === 'auto' ? 'bg-[#fff1f2] border-brand-accent text-brand-accent' : 'bg-white border-[#eee] text-[#555]'
                }`}
              >
                В автомобиле
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-2">
          {PROBLEM_EXAMPLES.map((item) => {
            const on = query.trim().toLowerCase() === item.label.toLowerCase()
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setQuery(on ? '' : item.label)}
                className={`flex-shrink-0 rounded-full px-3 py-1.5 text-[10px] font-medium border whitespace-nowrap ${
                  on
                    ? 'bg-[#fff1f2] border-brand-accent text-brand-accent font-bold'
                    : 'bg-white border-[#eee] text-[#555]'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('')
              setSelectedSubcategory('')
              setSelectedServiceIds([])
              setSelectedServiceLabel('')
              setSelectedDomain('')
              setCityFilter('')
            }}
            className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium border ${
              !selectedCategory && !activeCity
                ? 'bg-[#fff1f2] border-brand-accent text-brand-accent font-bold'
                : 'bg-[#f5f5f7] border-[#eee] text-[#555]'
            }`}
          >
            <LayoutGrid
              size={16}
              className={!selectedCategory && !activeCity ? 'text-brand-accent' : 'text-slate-500'}
              aria-hidden
            />
            Все
          </button>
          {activeCity && (
            <button
              type="button"
              onClick={() => setShowFiltersModal(true)}
              className="flex-shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium border whitespace-nowrap bg-[#fff1f2] border-brand-accent text-brand-accent font-bold"
            >
              <MapPin size={16} aria-hidden />
              {activeCity}
            </button>
          )}
          {chipCategories.map((cat) => {
            const isSelected = selectedCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id)
                  setSelectedSubcategory('')
                  setSelectedServiceIds([])
                  setSelectedServiceLabel('')
                }}
                className={`flex-shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-medium border whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#fff1f2] border-brand-accent text-brand-accent font-bold'
                    : 'bg-[#f5f5f7] border-[#eee] text-[#555]'
                }`}
              >
                <FilterIcon path={[cat.name]} size={16} className={isSelected ? 'text-brand-accent' : 'text-slate-500'} />
                {cat.name}
              </button>
            )
          })}
        </div>
      </div>

      <CompactPageBanner page="search" initialBanners={initialBanners} />

      <SearchStories key={user?.id || 'guest'} user={user} />

      <RadiusSetupBanner visible={radiusReady && !radiusConfigured} onSetup={() => setShowRadiusModal(true)} />

      {/* Stat bar */}
      <div className="flex flex-wrap items-center gap-2 px-3.5 py-2">
        {activeCity ? (
          <div className="flex items-center gap-1 bg-white border border-[#e5e5ea] rounded-full px-2.5 py-1.5 text-xs text-slate-600 font-medium max-w-[45%]">
            <MapPin size={14} className="shrink-0 text-brand-accent" />
            <strong className="text-[#1c1c1e] font-bold truncate">{activeCity}</strong>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowRadiusModal(true)}
            aria-label={radiusConfigured && radiusKm != null ? `Радиус поиска ${radiusKm} км` : 'Радиус поиска без ограничений'}
            className="flex items-center gap-1 bg-white border border-[#e5e5ea] rounded-full px-2.5 py-1.5 min-h-11 text-xs text-slate-600 font-medium active:scale-95 transition-transform"
          >
            <MapPin size={14} className="shrink-0 text-brand-accent" aria-hidden />
            <strong className="text-[#1c1c1e] font-bold">{radiusConfigured && radiusKm != null ? `${radiusKm} км` : 'Все'}</strong>
            <ChevronDown size={14} className="text-slate-500" aria-hidden />
          </button>
        )}
        <button
          type="button"
          disabled={showListSkeleton}
          className="inline-flex items-center gap-1 min-h-11 text-xs font-semibold text-brand-accent disabled:text-slate-500"
          onClick={() => {
            const title = document.getElementById('master-results-title')
            title?.focus({ preventScroll: true })
            title?.scrollIntoView({ block: 'start' })
          }}
        >
          К списку{!listError && <span>· {showListSkeleton ? '…' : listTotal}</span>}
          <ChevronDown size={14} aria-hidden />
        </button>
        <span className="ml-auto text-xs text-slate-600 font-medium">
          {hasCoords ? 'По расстоянию ↑' : 'По рейтингу ↓'}
        </span>
      </div>

      {/* Скроллер: топ по рейтингу — только если есть реальные оценки */}
      {listMasters.some((m) => (m.master_rating ?? 0) > 0) && (
      <MastersScrollerSection
        title="Топ мастера рядом"
        label="Рекомендуем"
        labelVariant="red"
        {...scrollerFilters}
      />
      )}

      <section className="px-2.5 min-[360px]:px-3.5 pt-3 pb-2" aria-labelledby="master-results-title" aria-busy={showListSkeleton}>
        <h2 id="master-results-title" tabIndex={-1} className="scroll-mt-20 text-[19px] leading-6 font-bold tracking-tight text-[#191b21] mb-3" aria-live="polite">
          {isFiltered ? 'Результаты поиска' : 'Все мастера'}
          {!listError && !showListSkeleton && <span className="ml-2 text-[15px] text-slate-500 font-medium"> {listTotal}</span>}
        </h2>

        {!readyToSearch && (
          <p className="text-[13px] text-slate-600 pb-2">Определяем местоположение для сортировки…</p>
        )}

        {listError && (
          <div role="alert" className="rounded-2xl bg-white p-4 text-sm text-slate-700">
            {listError}
            <button type="button" onClick={() => void loadList(1, true)} className="block min-h-11 text-brand-accent font-semibold">
              Попробовать снова
            </button>
          </div>
        )}

        {showListSkeleton ? (
          <div className="vm-master-grid pb-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <MasterListCardSkeleton key={i} />
            ))}
          </div>
        ) : listError ? null : listMasters.length === 0 ? (
          <div className="text-center rounded-2xl bg-white border border-[#e6e6eb] py-6 text-slate-600 text-sm px-4">
            {clarifyNeeded ? (
              <p>Уточните, где нужен мастер, чтобы не смешивать разные услуги.</p>
            ) : (
              <>
                <p className="text-[#191b21] font-semibold text-base mb-4 [overflow-wrap:anywhere]">
                  {emptyReason === 'no_match' && query.trim()
                    ? `По запросу «${query.trim()}» подходящих услуг не нашлось`
                    : 'Подходящих мастеров пока нет'}
                </p>
                <div className="flex flex-col gap-2 max-w-xs mx-auto">
                  <button type="button" onClick={() => setShowRadiusModal(true)} className="rounded-xl border border-[#dedee5] py-2.5 min-h-11 text-sm text-[#111]">
                    Изменить район
                  </button>
                  <button type="button" onClick={openFilters} className="rounded-xl border border-[#dedee5] py-2.5 min-h-11 text-sm text-[#111]">
                    Уточнить услугу
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const params = new URLSearchParams()
                      if (query.trim()) params.set('q', query.trim())
                      if (selectedCategory) params.set('category', selectedCategory)
                      if (selectedSubcategory) params.set('subcategory', selectedSubcategory)
                      router.push(`/orders/new?${params.toString()}`)
                    }}
                    className="rounded-xl bg-brand-accent text-white py-2.5 min-h-11 text-sm font-semibold"
                  >
                    Создать заказ
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="vm-master-grid pb-3">
            {listMasters.map((master, i) => (
              <MasterListCard
                key={master.id}
                master={master}
                colorIndex={i}
                matchedServiceIds={matchedServiceIds.length > 0 ? matchedServiceIds : selectedServiceIds}
                searchQuery={query}
                categoryId={selectedCategory}
                subcategoryId={selectedSubcategory}
              />
            ))}
          </div>
        )}

        {!showListSkeleton && !listError && listRemaining > 0 && (
          <div className="pb-2">
            <button
              type="button"
              onClick={() => void loadList(listPage + 1, false)}
              disabled={listLoading || listLoadingMore}
              className="w-full border-[1.5px] border-brand-accent rounded-xl py-3 text-[13px] font-bold text-brand-accent active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {listLoadingMore
                ? 'Загрузка…'
                : `Показать ещё · ${listRemaining}`}
            </button>
          </div>
        )}
      </section>

      <div className="h-2 bg-[#f2f2f7]" aria-hidden />

      {/* Скроллер: товары только под выбранную задачу / специализацию мастера */}
      {(productScrollerSlugs?.categorySlugs?.length || productScrollerSlugs?.subcategorySlugs?.length) ? (
      <ProductsScrollerSection
        title="Товары для вашей задачи"
        label="Вам понадобится"
        labelVariant="blue"
        href="/products"
        linkLabel="Каталог →"
        categorySlugs={productScrollerSlugs?.categorySlugs}
        subcategorySlugs={productScrollerSlugs?.subcategorySlugs}
        lat={lat}
        lng={lng}
        radiusKm={radiusKm}
        city={userLocCity || cityFilter || undefined}
        showRadius={false}
        requireTaskMatch
      />
      ) : null}

      <div className="h-2 bg-[#f2f2f7]" aria-hidden />

      {/* Модалка фильтров */}
          {showFiltersModal && (
            <div
              className="fixed inset-0 z-50 bg-black/40"
              onClick={() => setShowFiltersModal(false)}
            >
              <div
                className="absolute inset-0 bottom-16 bg-white flex flex-col rounded-t-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-border-light">
                  <button
                    onClick={() => setShowFiltersModal(false)}
                    className="text-slate-500 hover:text-graphite-secondary w-8 h-8 flex items-center justify-center"
                    aria-label="Закрыть"
                  >
                    <X size={22} />
                  </button>
                  <div className="text-base font-semibold text-graphite-secondary">
                    {filterStepMasters === 'category' && 'Фильтры'}
                    {filterStepMasters === 'subcategory' && 'Подкатегория'}
                    {filterStepMasters === 'service' && 'Услуга'}
                  </div>
                  <button
                    onClick={() => {
                      setDraftCategory('')
                      setDraftSubcategory('')
                      setDraftServiceIds([])
                      setDraftCity('')
                      setFilterStepMasters('category')
                    }}
                    className="text-xs text-text-secondary hover:text-graphite-secondary font-medium"
                  >
                    Сбросить фильтры
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-6">
                  <div className="mb-5" ref={cityInputWrapperRef}>
                    <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                      <MapPin className="inline mr-1 -mt-0.5 text-brand-accent" size={16} />
                      Город
                    </label>
                    <p className="text-xs text-text-secondary mb-2">
                      Можно искать только по городу — категория не обязательна
                    </p>
                    <div className="relative">
                      <input
                        type="text"
                        value={draftCity}
                        onChange={(e) => setDraftCity(e.target.value)}
                        onFocus={() => citySuggestions.length > 0 && setShowCitySuggestions(true)}
                        placeholder="Ваш город"
                        className="input w-full h-11 text-sm pr-9"
                        autoComplete="off"
                      />
                      {draftCity.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftCity('')
                            setCitySuggestions([])
                            setShowCitySuggestions(false)
                          }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-text-secondary hover:text-graphite-secondary w-7 h-7 flex items-center justify-center"
                          aria-label="Очистить город"
                        >
                          <X size={16} />
                        </button>
                      )}
                      {showCitySuggestions && citySuggestions.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-white rounded-xl border border-border-light shadow-lg overflow-hidden max-h-[220px] overflow-y-auto">
                          {loadingCitySuggestions ? (
                            <div className="px-3 py-2 text-xs text-text-secondary">Загрузка…</div>
                          ) : (
                            <ul className="py-1">
                              {citySuggestions.map((item, i) => (
                                <li key={`${item.lat}-${item.lng}-${i}`}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDraftCity(pickCityLabel(item))
                                      setShowCitySuggestions(false)
                                      setCitySuggestions([])
                                    }}
                                    className="w-full text-left px-3 py-2.5 hover:bg-bg-secondary text-sm text-graphite-secondary"
                                  >
                                    {pickCityLabel(item)}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <label className="block text-sm font-semibold text-graphite-secondary mb-2">Поиск услуги</label>
                  <input
                    type="text"
                    value={filterServiceQuery}
                    onChange={(e) => setFilterServiceQuery(e.target.value)}
                    placeholder="Например: установка кондиционера"
                    className="input w-full h-11 text-sm mb-3"
                  />
                  {filterServiceHits.length > 0 && (
                    <ul className="mb-4 border border-border-light rounded-xl overflow-hidden">
                      {filterServiceHits.map((hit) => (
                        <li key={hit.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftCategory(hit.categoryId)
                              setDraftSubcategory(hit.subcategoryId)
                              setDraftServiceIds([hit.id])
                              setFilterStepMasters('service')
                              setFilterServiceQuery('')
                            }}
                            className="w-full min-h-11 text-left px-3 py-2 hover:bg-bg-secondary flex items-center gap-2"
                          >
                            <FilterIcon
                              path={[...hit.path.split('→').map((part) => part.trim()).filter(Boolean), hit.name]}
                              size={24}
                              className="text-slate-500"
                            />
                            <span className="min-w-0">
                              <span className="block text-sm text-graphite-secondary">{hit.name}</span>
                              <span className="block text-[11px] text-text-secondary">{hit.path}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wide">
                    Категория мастера
                  </div>

                  {filterStepMasters === 'category' && (
                    <div className="grid grid-cols-3 gap-1">
                      {categoriesForFilter.map((cat) => {
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setDraftCategory(cat.id)
                              setDraftSubcategory('')
                              setDraftServiceIds([])
                              setFilterStepMasters('subcategory')
                            }}
                            className={`flex flex-col overflow-hidden rounded-xl border transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent ${
                              draftCategory === cat.id
                                ? 'border-brand-accent bg-brand-accent/5 text-brand-accent'
                                : 'border-border-light text-graphite-secondary hover:border-brand-accent/30 hover:bg-bg-secondary'
                            }`}
                          >
                            <div className={`w-full aspect-square flex-shrink-0 bg-bg-secondary flex items-center justify-center ${draftCategory === cat.id ? 'text-brand-accent' : 'text-slate-500'}`}>
                              <FilterIcon path={[cat.name]} size={32} />
                            </div>
                            <span className="text-sm font-medium text-center leading-tight line-clamp-2 px-1 py-2 block">
                              {cat.name}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {filterStepMasters === 'subcategory' && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setFilterStepMasters('category'); setDraftSubcategory(''); setDraftServiceIds([]) }}
                        className="flex items-center gap-2 text-sm text-text-secondary hover:text-graphite-secondary font-medium mb-4"
                      >
                        ← Назад к категориям
                      </button>
                      {draftCategory && (
                        <div className="p-3 bg-bg-secondary rounded-lg mb-4">
                          <span className="text-sm font-semibold text-graphite-secondary">
                            {categoriesForFilter.find((c) => c.id === draftCategory)?.name || draftCategoryNode?.name}
                          </span>
                        </div>
                      )}
                      <div className="text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wide">
                        Подкатегория
                      </div>
                      <div className="grid grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
                        {subcategoriesForFilter.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setDraftSubcategory(sub.id)
                              setDraftServiceIds([])
                              setFilterStepMasters('service')
                            }}
                            className={`min-h-11 border rounded-xl p-3 text-left text-sm transition-all flex items-center gap-2 ${
                              draftSubcategory === sub.id
                                ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-medium'
                                : 'border-border-light text-graphite-secondary hover:border-brand-accent/30 hover:bg-bg-secondary'
                            }`}
                          >
                            <FilterIcon
                              path={[
                                categoriesForFilter.find((c) => c.id === draftCategory)?.name || draftCategoryNode?.name || '',
                                sub.name,
                              ].filter(Boolean)}
                              size={24}
                            />
                            <span className="min-w-0 leading-tight">{sub.name}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {filterStepMasters === 'service' && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setFilterStepMasters('subcategory'); setDraftServiceIds([]) }}
                        className="flex items-center gap-2 text-sm text-text-secondary hover:text-graphite-secondary font-medium mb-4"
                      >
                        ← Назад к подкатегориям
                      </button>
                      {(draftCategory || draftSubcategory) && (
                        <div className="p-3 bg-bg-secondary rounded-lg mb-4">
                          <span className="text-sm font-semibold text-graphite-secondary">
                            {draftSubcategoryNode?.name || categoriesForFilter.find((c) => c.id === draftCategory)?.name}
                          </span>
                        </div>
                      )}
                      <div className="text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wide">
                        Услуга
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {servicesForFilter.map((svc) => (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => {
                              setDraftServiceIds((prev) =>
                                prev.includes(svc.id) ? prev.filter((id) => id !== svc.id) : [...prev, svc.id]
                              )
                            }}
                            className={`min-h-11 border rounded-xl p-3 text-left text-sm transition-all flex items-center gap-2 ${
                              draftServiceIds.includes(svc.id)
                                ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-medium'
                                : 'border-border-light text-graphite-secondary hover:border-brand-accent/30 hover:bg-bg-secondary'
                            }`}
                          >
                            <FilterIcon
                              path={[
                                categoriesForFilter.find((c) => c.id === draftCategory)?.name || '',
                                draftSubcategoryNode?.name || '',
                                svc.name,
                              ].filter(Boolean)}
                              size={24}
                            />
                            <span className="min-w-0 leading-tight">{svc.name}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="p-4 border-t border-border-light bg-white">
                  <button
                    type="button"
                    onClick={applyDraftFilters}
                    className="btn btn-primary w-full h-12 text-base font-semibold"
                  >
                    Применить фильтры
                  </button>
                </div>
              </div>
            </div>
          )}

      <RadiusPickerModal
        isOpen={showRadiusModal}
        currentRadiusKm={radiusKm ?? 50}
        lat={lat}
        lng={lng}
        city={userLocCity}
        resultsCount={listTotal}
        resultsUnit="мастеров"
        onSelect={(km, origin) => {
          setRadiusKm(km)
          if (origin) setOrigin(origin.lat, origin.lng)
        }}
        onClose={() => setShowRadiusModal(false)}
      />

    </div>
  )
}

export default function SearchClient({
  initialBanners = null,
  initialMasters = null,
  initialTotal = 0,
}: SearchContentProps) {
  return (
    <Suspense fallback={<SearchLoading />}>
      <SearchContent
        initialBanners={initialBanners}
        initialMasters={initialMasters}
        initialTotal={initialTotal}
      />
    </Suspense>
  )
}

