'use client'

import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '../providers'
import { supabase, PortfolioItem, PortfolioComment, Product } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import CompactPageBanner from '@/components/CompactPageBanner'
import Link from 'next/link'
import { ArrowLeft } from '@/components/icons'
import StoriesCircle from '@/components/StoriesCircle'
import { Story } from '@/lib/supabase'
import InstagramGrid, { type InstagramGridItem } from '@/components/feed/InstagramGrid'
import FeedPostCard from '@/components/feed/FeedPostCard'
import { captureMark, restoreMark, type Mark } from '@/lib/feed-position'
import '@/components/feed/feed.css'

interface ItemWithInteractions extends PortfolioItem {
  liked?: boolean
  comments?: PortfolioComment[]
  showComments?: boolean
}

type UnifiedFeedItem = {
  key: string
  type: 'portfolio' | 'product'
  created_at: string
  portfolio?: ItemWithInteractions
  product?: Product & {
    seller?: {
      id: string
      full_name?: string | null
      avatar_url?: string | null
      role?: string
      city?: string | null
      is_pro?: boolean | null
      pro_until?: string | null
    } | null
  }
}

type Move = { token: string; mark: Mark }

const READER_OFFSET = 60

function jumpWindowScroll(top: number) {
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

export default function FeedPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [items, setItems] = useState<UnifiedFeedItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [page, setPage] = useState(1)
  const [stories, setStories] = useState<Story[]>([])
  const [commentTexts, setCommentTexts] = useState<Record<string, string>>({})
  const [submittingComments, setSubmittingComments] = useState<Record<string, boolean>>({})
  const [feedTab, setFeedTab] = useState<'all' | 'masters' | 'sellers'>('all')
  const [feedMode, setFeedMode] = useState<'following' | 'explore'>('following')
  const [initialFeedModeResolved, setInitialFeedModeResolved] = useState(false)
  const [exploreView, setExploreView] = useState<'grid' | 'feed'>('grid')
  const [move, setMove] = useState<Move | null>(null)
  const [streamPad, setStreamPad] = useState(0)
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null)
  const nodesRef = useRef(new Map<string, HTMLElement>())
  const gridMarkRef = useRef<Mark | null>(null)
  const followingScrollRef = useRef(0)
  const exploreGridScrollRef = useRef(0)
  const fetchGenRef = useRef(0)
  const readerHistoryRef = useRef(false)
  const padTriesRef = useRef(0)

  const ITEMS_PER_PAGE = 9

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/')
    }
  }, [user, authLoading, router])

  useEffect(() => {
    if (!user || initialFeedModeResolved) return
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)
        .limit(1)
      if (cancelled) return
      if (!error && (!data || data.length === 0)) {
        setFeedMode('explore')
      }
      setInitialFeedModeResolved(true)
    })()
    return () => {
      cancelled = true
    }
  }, [user, initialFeedModeResolved])

  useEffect(() => {
    if (user && initialFeedModeResolved) {
      fetchItems(1, true)
    }
  }, [user, feedMode, initialFeedModeResolved])

  useEffect(() => {
    setExploreView('grid')
    setMove(null)
    setStreamPad(0)
    gridMarkRef.current = null
    if (readerHistoryRef.current) {
      readerHistoryRef.current = false
      window.history.replaceState({ ...(window.history.state || {}), vfReader: false }, '', window.location.href)
    }
  }, [feedMode, feedTab])

  useEffect(() => {
    if (user) {
      fetchStories()
    }
  }, [user])

  useEffect(() => {
    const handleFocus = () => {
      if (user) fetchStories()
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [user])

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current
    if (!sentinel || items.length === 0 || !hasMore || loadingMore) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMore()
      },
      { rootMargin: '200px', threshold: 0 }
    )
    obs.observe(sentinel)
    return () => obs.disconnect()
  }, [items.length, hasMore, loadingMore, exploreView, feedMode])

  useEffect(() => {
    const onPop = () => {
      if (!readerHistoryRef.current) return
      readerHistoryRef.current = false
      closeReader(false)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useLayoutEffect(() => {
    if (!move) return
    let cancelled = false
    let frame = 0
    let tries = 0
    const started = Date.now()

    const finish = () => {
      padTriesRef.current = 0
      setMove((current) => (current?.token === move.token ? null : current))
    }

    const run = () => {
      if (cancelled) return
      const keys = filteredKeys()
      const restored = restoreMark(move.mark, keys, nodesRef.current, null)
      const node =
        nodesRef.current.get(move.mark.key) ||
        (keys.length ? nodesRef.current.get(keys[Math.max(0, Math.min(keys.length - 1, move.mark.index))]) : undefined)
      const top = node ? node.getBoundingClientRect().top : null
      const settled = restored && top != null && Math.abs(top - move.mark.offset) <= 3

      if (exploreView === 'feed' && node && top != null && top > move.mark.offset + 3 && padTriesRef.current < 1) {
        padTriesRef.current += 1
        setStreamPad((pad) => Math.max(pad, window.innerHeight))
        frame = window.requestAnimationFrame(run)
        return
      }

      if ((!settled && tries < 24) || Date.now() - started < 280) {
        tries += 1
        frame = window.requestAnimationFrame(run)
        return
      }
      finish()
    }

    run()
    const later = window.setTimeout(run, 120)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      window.clearTimeout(later)
    }
  }, [move, exploreView, items.length, feedTab, streamPad])

  const filteredKeys = () =>
    items
      .filter((item) => {
        if (feedTab === 'masters') return item.type === 'portfolio'
        if (feedTab === 'sellers') return item.type === 'product'
        return true
      })
      .map((item) => item.key)

  const fetchItems = async (pageNum: number = 1, reset: boolean = false) => {
    const gen = ++fetchGenRef.current
    try {
      if (reset) {
        setLoading(true)
        setPage(1)
        setItems([])
        setHasMore(true)
      } else {
        setLoadingMore(true)
      }

      let followingIds: string[] = []

      if (feedMode === 'following') {
        const { data: subs, error: subsError } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', user!.id)
        if (subsError) throw subsError
        followingIds = subs?.map((s) => s.following_id) || []

        if (followingIds.length === 0) {
          if (gen !== fetchGenRef.current) return
          setItems([])
          setLoading(false)
          setLoadingMore(false)
          setHasMore(false)
          return
        }
      }

      const from = (pageNum - 1) * ITEMS_PER_PAGE
      const to = from + ITEMS_PER_PAGE - 1

      let portfolioQuery = supabase
        .from('portfolio_items')
        .select(
          `
          *,
          master:profiles(id, full_name, avatar_url, role, city, is_pro, pro_until)
        `,
          { count: 'exact' }
        )
        .order('created_at', { ascending: false })
        .range(from, to)

      let productsQuery = supabase
        .from('products')
        .select(
          `
          *,
          seller:profiles(id, full_name, avatar_url, role, city, is_pro, pro_until)
        `,
          { count: 'exact' }
        )
        .eq('in_stock', true)
        .order('created_at', { ascending: false })
        .range(from, to)

      if (feedMode === 'following') {
        portfolioQuery = portfolioQuery.in('master_id', followingIds)
        productsQuery = productsQuery.in('seller_id', followingIds)
      }

      const [portfolioRes, productsRes] = await Promise.all([portfolioQuery, productsQuery])
      const rangeMiss = (error: { code?: string; message?: string } | null) =>
        !!error && (error.code === 'PGRST103' || /range not satisfiable/i.test(error.message || ''))
      if (portfolioRes.error && !rangeMiss(portfolioRes.error)) throw portfolioRes.error
      if (productsRes.error && !rangeMiss(productsRes.error)) throw productsRes.error
      if (gen !== fetchGenRef.current) return

      const portfolioItems = rangeMiss(portfolioRes.error) ? [] : ((portfolioRes.data as PortfolioItem[]) || [])
      const products = rangeMiss(productsRes.error) ? [] : ((productsRes.data as Product[]) || [])

      let portfolioWithInteractions: ItemWithInteractions[] = portfolioItems.map((item) => ({
        ...item,
        liked: false,
        comments: [],
        showComments: false,
      }))

      if (portfolioItems.length > 0 && user) {
        const itemIds = portfolioItems.map((item) => item.id)
        const [{ data: likesData }, { data: commentsData }] = await Promise.all([
          supabase
            .from('portfolio_likes')
            .select('portfolio_item_id')
            .eq('user_id', user.id)
            .in('portfolio_item_id', itemIds),
          supabase
            .from('portfolio_comments')
            .select(
              `
            *,
            user:profiles(id, full_name, avatar_url, role)
          `
            )
            .in('portfolio_item_id', itemIds)
            .order('created_at', { ascending: true })
            .limit(60),
        ])

        const likedItemIds = new Set(likesData?.map((l) => l.portfolio_item_id) || [])
        const commentsByItem = new Map<string, PortfolioComment[]>()
        commentsData?.forEach((comment: any) => {
          const itemId = comment.portfolio_item_id
          if (!commentsByItem.has(itemId)) commentsByItem.set(itemId, [])
          commentsByItem.get(itemId)!.push(comment as PortfolioComment)
        })

        portfolioWithInteractions = portfolioItems.map((item) => ({
          ...item,
          liked: likedItemIds.has(item.id),
          comments: commentsByItem.get(item.id)?.slice(0, 3) || [],
          showComments: false,
        }))
      }

      const unified: UnifiedFeedItem[] = [
        ...portfolioWithInteractions.map((item) => ({
          key: `portfolio-${item.id}`,
          type: 'portfolio' as const,
          created_at: item.created_at,
          portfolio: item,
        })),
        ...products.map((product) => ({
          key: `product-${product.id}`,
          type: 'product' as const,
          created_at: product.created_at,
          product: product as UnifiedFeedItem['product'],
        })),
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

      if (reset) {
        setItems(unified)
      } else {
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.key))
          return [...prev, ...unified.filter((i) => !seen.has(i.key))]
        })
      }

      const portfolioHasMore =
        portfolioItems.length === ITEMS_PER_PAGE && (portfolioRes.count || 0) > pageNum * ITEMS_PER_PAGE
      const productsHasMore =
        products.length === ITEMS_PER_PAGE && (productsRes.count || 0) > pageNum * ITEMS_PER_PAGE
      setHasMore(portfolioHasMore || productsHasMore)
    } catch (error) {
      console.error('Error fetching feed items:', error)
      if (gen === fetchGenRef.current) setHasMore(false)
    } finally {
      if (gen === fetchGenRef.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }

  const loadMore = () => {
    if (!loadingMore && hasMore) {
      const nextPage = page + 1
      setPage(nextPage)
      fetchItems(nextPage, false)
    }
  }

  const fetchStories = async () => {
    if (!user) return
    try {
      const params = new URLSearchParams({
        page: 'feed',
        currentUserId: user.id,
      })
      const response = await fetch(`/api/stories?${params.toString()}`)
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || 'Failed to fetch stories')
      }
      const data = await response.json()
      setStories(data.stories || [])
    } catch (error) {
      console.error('Error fetching stories:', error)
      setStories([])
    }
  }

  const updatePortfolio = (
    itemId: string,
    patch: (p: ItemWithInteractions) => ItemWithInteractions
  ) => {
    setItems((prev) =>
      prev.map((i) =>
        i.type === 'portfolio' && i.portfolio?.id === itemId && i.portfolio
          ? { ...i, portfolio: patch(i.portfolio) }
          : i
      )
    )
  }

  const handleLike = async (itemId: string) => {
    if (!user) {
      router.push('/auth/login')
      return
    }

    const wrap = items.find((i) => i.type === 'portfolio' && i.portfolio?.id === itemId)
    const item = wrap?.portfolio
    if (!item) return

    try {
      if (item.liked) {
        const { error } = await supabase
          .from('portfolio_likes')
          .delete()
          .eq('portfolio_item_id', itemId)
          .eq('user_id', user.id)

        if (error) throw error
        updatePortfolio(itemId, (p) => ({
          ...p,
          liked: false,
          likes_count: Math.max(0, (p.likes_count || 0) - 1),
        }))
      } else {
        const { error } = await supabase.from('portfolio_likes').insert({
          portfolio_item_id: itemId,
          user_id: user.id,
        })

        if (error) throw error
        updatePortfolio(itemId, (p) => ({
          ...p,
          liked: true,
          likes_count: (p.likes_count || 0) + 1,
        }))
      }
    } catch (error) {
      console.error('Error toggling like:', error)
    }
  }

  const setCommentsOpen = (itemId: string, open: boolean) => {
    updatePortfolio(itemId, (p) => ({ ...p, showComments: open }))
  }

  const fetchAllComments = async (itemId: string) => {
    try {
      const { data, error } = await supabase
        .from('portfolio_comments')
        .select(
          `
          *,
          user:profiles(id, full_name, avatar_url, role)
        `
        )
        .eq('portfolio_item_id', itemId)
        .order('created_at', { ascending: true })

      if (error) throw error

      updatePortfolio(itemId, (p) => ({
        ...p,
        comments: (data as PortfolioComment[]) || [],
      }))
    } catch (error) {
      console.error('Error fetching comments:', error)
    }
  }

  const handleSubmitComment = async (itemId: string) => {
    if (!user) {
      router.push('/auth/login')
      return
    }

    const commentText = commentTexts[itemId]?.trim()
    if (!commentText) return

    setSubmittingComments({ ...submittingComments, [itemId]: true })
    try {
      const { error } = await supabase.from('portfolio_comments').insert({
        portfolio_item_id: itemId,
        user_id: user.id,
        content: commentText,
      })

      if (error) throw error

      setCommentTexts({ ...commentTexts, [itemId]: '' })
      await fetchAllComments(itemId)

      updatePortfolio(itemId, (p) => ({
        ...p,
        comments_count: (p.comments_count || 0) + 1,
        showComments: true,
      }))
    } catch (error) {
      console.error('Error submitting comment:', error)
    } finally {
      setSubmittingComments({ ...submittingComments, [itemId]: false })
    }
  }

  const bindNode = (key: string) => (node: HTMLElement | null) => {
    if (node) nodesRef.current.set(key, node)
    else nodesRef.current.delete(key)
  }

  const openFeedFromGrid = (gridItem: InstagramGridItem, index: number, tile: HTMLButtonElement) => {
    exploreGridScrollRef.current = window.scrollY
    const mark = captureMark(gridItem.key, index, tile, null)
    gridMarkRef.current = mark
    setStreamPad(0)
    padTriesRef.current = 0
    setExploreView('feed')
    setMove({
      token: `open-${gridItem.key}-${Date.now()}`,
      mark: { ...mark, offset: READER_OFFSET },
    })
    if (!readerHistoryRef.current) {
      window.history.pushState({ ...(window.history.state || {}), vfReader: true }, '', window.location.href)
      readerHistoryRef.current = true
    }
  }

  const closeReader = (fromButton: boolean) => {
    const mark = gridMarkRef.current
    setExploreView('grid')
    setStreamPad(0)
    if (mark) {
      setMove({ token: `back-${mark.key}-${Date.now()}`, mark })
    } else {
      jumpWindowScroll(exploreGridScrollRef.current)
    }
    if (fromButton && readerHistoryRef.current) {
      readerHistoryRef.current = false
      window.history.back()
    }
  }

  const switchMode = (mode: 'following' | 'explore') => {
    if (feedMode === 'following') followingScrollRef.current = window.scrollY
    if (feedMode === 'explore' && exploreView === 'grid') exploreGridScrollRef.current = window.scrollY
    setFeedMode(mode)
    if (mode === 'explore') setExploreView('grid')
    requestAnimationFrame(() => {
      jumpWindowScroll(mode === 'following' ? followingScrollRef.current : exploreGridScrollRef.current)
    })
  }

  if (authLoading || !initialFeedModeResolved || loading) {
    return (
      <div className="vf min-h-screen bg-[#f4f4f4] max-w-lg mx-auto">
        <div className="h-11 bg-white border-b border-[#e8e8e8] animate-pulse" />
        <div className="vf-grid">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="vf-tile bg-[#efefef] animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (!user) return null

  const FEED_TABS = [
    { key: 'all' as const, label: 'Все' },
    { key: 'masters' as const, label: 'Мастера' },
    { key: 'sellers' as const, label: 'Продавцы' },
  ]

  const filteredItems = items.filter((item) => {
    if (feedTab === 'masters') return item.type === 'portfolio'
    if (feedTab === 'sellers') return item.type === 'product'
    return true
  })

  const gridItems: InstagramGridItem[] = filteredItems.map((item) => {
    if (item.type === 'product' && item.product) {
      return {
        key: item.key,
        kind: 'product' as const,
        imageUrl: item.product.images?.[0] || null,
        title: item.product.name,
        price: item.product.price,
        mediaCount: item.product.images?.length || 0,
      }
    }
    const p = item.portfolio!
    return {
      key: item.key,
      kind: 'portfolio' as const,
      imageUrl: p.images?.[0] || null,
      videoUrl: p.videos?.[0] || null,
      title: p.title,
      likesCount: p.likes_count ?? 0,
      mediaCount: (p.images?.length || 0) + (p.videos?.length || 0),
    }
  })

  const showGrid = feedMode === 'explore' && exploreView === 'grid'
  const showFeedList = feedMode === 'following' || (feedMode === 'explore' && exploreView === 'feed')
  const reading = feedMode === 'explore' && exploreView === 'feed'
  const filterLabel = FEED_TABS.find((tab) => tab.key === feedTab)?.label || 'Все'
  const showStories =
    stories.length > 0 || (!!user && (user.role === 'master' || user.role === 'seller'))

  const renderFeedList = () => (
    <div className="vf-stream" style={{ paddingBottom: streamPad || undefined }}>
      {filteredItems.map((feedItem) => {
        if (feedItem.type === 'product' && feedItem.product) {
          return (
            <div key={feedItem.key} ref={bindNode(feedItem.key)} tabIndex={-1} data-feed-key={feedItem.key}>
              <FeedPostCard type="product" item={feedItem.product} createdAt={feedItem.created_at} />
            </div>
          )
        }
        const item = feedItem.portfolio
        if (!item) return null
        return (
          <div key={feedItem.key} ref={bindNode(feedItem.key)} tabIndex={-1} data-feed-key={feedItem.key}>
            <FeedPostCard
              type="portfolio"
              item={item}
              commentText={commentTexts[item.id] || ''}
              submittingComment={!!submittingComments[item.id]}
              onCommentChange={(text) => setCommentTexts((prev) => ({ ...prev, [item.id]: text }))}
              onLike={() => handleLike(item.id)}
              onToggleComments={() => {
                const nextOpen = !item.showComments
                setCommentsOpen(item.id, nextOpen)
                if (nextOpen) void fetchAllComments(item.id)
              }}
              onSubmitComment={() => void handleSubmitComment(item.id)}
            />
          </div>
        )
      })}
      <div ref={loadMoreSentinelRef} className="h-8 w-full" aria-hidden />
      {loadingMore && <p className="text-center text-xs text-[#8e8e8e] py-3">Загрузка…</p>}
    </div>
  )

  return (
    <div className={'vf min-h-screen bg-[#f4f4f4] max-w-lg mx-auto w-full pb-24' + (reading ? ' vf-reading' : '')}>
      {reading ? <Navbar bottomOnly /> : <Navbar />}

      {!reading && (
        <nav className="vf-tabs" aria-label="Режим ленты">
          <button
            type="button"
            className="vf-btn vf-tab"
            aria-pressed={feedMode === 'following'}
            onClick={() => switchMode('following')}
          >
            <span>Подписки</span>
          </button>
          <button
            type="button"
            className="vf-btn vf-tab"
            aria-pressed={feedMode === 'explore'}
            onClick={() => switchMode('explore')}
          >
            <span>Рекомендации</span>
          </button>
        </nav>
      )}

      {reading && (
        <nav className="vf-tabs" aria-label="Просмотр рекомендаций">
          <button
            type="button"
            className="vf-btn"
            aria-label="Назад к сетке"
            onClick={() => closeReader(true)}
          >
            <ArrowLeft size={22} />
          </button>
          <b>Рекомендации</b>
          <small>{filterLabel}</small>
        </nav>
      )}

      {!reading && showStories && (
        <div className="vf-stories-slot">
          <StoriesCircle
            stories={stories}
            currentUser={user}
            showCreateButton
            feedCompact
            onStoryCreated={fetchStories}
          />
        </div>
      )}

      {!reading && (
        <nav className="vf-filters" aria-label="Фильтр авторов">
          {FEED_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className="vf-btn vf-chip"
              aria-pressed={feedTab === tab.key}
              onClick={() => setFeedTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      )}

      {showGrid && (
        <div className="px-0 pt-0">
          <CompactPageBanner page="feed" />
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="vf-center">
          <h2>{feedMode === 'following' ? 'В подписках пока пусто' : 'Пока нет публикаций'}</h2>
          <p>
            {feedMode === 'following'
              ? 'Подпишитесь на мастеров и продавцов — их посты появятся здесь'
              : 'Работы мастеров и товары продавцов появятся в сетке'}
          </p>
          {feedMode === 'following' && (
            <div className="flex flex-col gap-2 max-w-[220px] mx-auto">
              <Link href="/search" className="bg-[#c7362f] text-white text-[13px] font-semibold py-2 rounded-lg">
                Найти мастеров
              </Link>
              <button type="button" onClick={() => switchMode('explore')} className="text-[13px] font-semibold text-[#c7362f]">
                Смотреть рекомендации
              </button>
            </div>
          )}
        </div>
      ) : showGrid ? (
        <>
          <div
            ref={(node) => {
              if (!node) {
                nodesRef.current.clear()
                return
              }
              gridItems.forEach((item) => {
                const tile = node.querySelector(`[data-feed-key="${item.key}"]`) as HTMLElement | null
                if (tile) nodesRef.current.set(item.key, tile)
              })
            }}
          >
            <InstagramGrid items={gridItems} onItemClick={openFeedFromGrid} />
          </div>
          <div ref={loadMoreSentinelRef} className="h-8 w-full" aria-hidden />
          {loadingMore && <p className="text-center text-xs text-[#8e8e8e] py-3">Загрузка…</p>}
        </>
      ) : showFeedList ? (
        renderFeedList()
      ) : null}
    </div>
  )
}
