'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { useAuth } from '@/app/providers'
import { supabase, Product } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import {
  ArrowLeft as ArrowLeftIcon,
  MapPin, Clock, Truck, Share2, MessageCircle,
  ChevronRight,
  Pencil,
  Phone,
  Star,
  X,
} from '@/components/icons'
import Link from 'next/link'
import ProductWork from '@/components/ProductWork'
import {workRule} from '@/lib/product-work'
import ProductGallery from '@/components/catalog/ProductGallery'
import { cardPrice, cardStock } from '@/lib/product-card'
import { deliveryLabel, detailStock, phoneLink } from '@/lib/product-detail'
import './product-detail.css'
import GuestAwareProfileLink from '@/components/GuestAwareProfileLink'
import { loginUrl, sanitizeProductForGuest } from '@/lib/guest-access'
import ReviewCard from '@/components/ReviewCard'
import ReviewForm from '@/components/ReviewForm'
import ReviewReplyForm from '@/components/ReviewReplyForm'
import ProductComments from '@/components/ProductComments'
import ProductChatModal from '@/components/chats/ProductChatModal'

export default function ProductPage() {
  const params = useParams()
  const id = Array.isArray(params.id) ? params.id[0] : params.id
  const {user, loading} = useAuth()
  if (loading) return <div className="pd-state" role="status">Загрузка…</div>
  return <ProductScreen key={id+':'+(user?.id || 'guest')} id={id}/>
}

function ProductScreen({id}:{id:string}) {
  const {user} = useAuth()
  const router = useRouter()
  const replyTo = useSearchParams().get('replyTo')
  const [product, setProduct] = useState<Product|null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [showChatModal, setShowChatModal] = useState(false)
  const [productReviews, setProductReviews] = useState<any[]>([])
  const [reviewTotal, setReviewTotal] = useState<number|null>(null)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewError, setReviewError] = useState(false)
  const [showReviewForm, setShowReviewForm] = useState(false)
  const [editingReview, setEditingReview] = useState<any>(null)
  const [replyingToReview, setReplyingToReview] = useState<string | null>(null)
  const [canReview, setCanReview] = useState(false)
  const [shareState, setShareState] = useState('')
  const requests = useRef({ product: 0, reviews: 0 })
  const signedIn = !!user
  const fetchProduct = useCallback(async () => {
    const key = ++requests.current.product
    setFailed(false)
    try {
      const query = (extra:boolean) => supabase.from('products').select(`
        *,seller:profiles!seller_id(id,full_name,avatar_url,city,store_address,seller_rating,seller_reviews_count${signedIn?',phone':''}${extra?',work_hours,delivery_available,delivery_zones':''}),
        category_ref:product_categories(id,name,section,slug),
        subcategory_ref:product_subcategories(id,name,slug,category_id)
      `).eq('id',id).maybeSingle()
      let result = await query(true)
      if (result.error?.code === '42703' && /work_hours|delivery_available|delivery_zones/.test(result.error.message)) {
        result = await query(false)
      }
      if (result.error) throw result.error
      if (key===requests.current.product) setProduct(result.data ? sanitizeProductForGuest(result.data as unknown as Product,signedIn) : null)
    } catch {
      if (key===requests.current.product) setFailed(true)
    } finally {
      if (key===requests.current.product) setLoading(false)
    }
  },[id,signedIn])

  const fetchProductReviews = useCallback(async (offset=0) => {
    const key = ++requests.current.reviews
    setReviewsLoading(true)
    setReviewError(false)
    try {
      const {data,error,count} = await supabase.from('product_reviews').select(`
        *,reviewer:profiles!reviewer_id(id,full_name,avatar_url,role),
        seller:profiles!seller_id(id,full_name),product:products!product_id(id,name)
      `,{count:'exact'}).eq('product_id',id).order('created_at',{ascending:false}).order('id').range(offset,offset+4)
      if (error) throw error
      const rows = data || []
      const replies = new Map<string,any[]>()
      if (rows.length) {
        const response = await supabase.from('review_replies').select('*,author:profiles!author_id(id,full_name,avatar_url)')
          .eq('review_type','product').in('review_id',rows.map(x=>x.id)).order('created_at',{ascending:true})
        if (response.error) throw response.error
        for (const r of response.data || []) {
          if (!replies.has(r.review_id)) replies.set(r.review_id,[])
          replies.get(r.review_id)!.push(r)
        }
      }
      if (key!==requests.current.reviews) return
      const page = rows.map(x=>({...x,replies:replies.get(x.id)||[]}))
      setReviewTotal(count ?? offset+rows.length)
      setProductReviews(prev=>offset ? Array.from(new Map([...prev,...page].map(r=>[r.id,r])).values()) : page)
    } catch {
      if (key===requests.current.reviews) setReviewError(true)
    } finally {
      if (key===requests.current.reviews) setReviewsLoading(false)
    }
  },[id])

  useEffect(()=>{
    void fetchProduct()
    void fetchProductReviews()
    const pending = requests.current
    return () => { pending.product++; pending.reviews++ }
  },[fetchProduct,fetchProductReviews])
  const seller = product?.seller
  const sellerId = product?.seller_id || seller?.id
  const isOwner = !!user && user.id===sellerId
  useEffect(()=>{
    setCanReview(false)
    if (!signedIn || !sellerId || isOwner) return
    const controller = new AbortController()
    async function check(){
      try {
        const {data:{session}}=await supabase.auth.getSession()
        if (!session?.access_token) return
        const params = new URLSearchParams({type:'product',targetId:id,sellerId:sellerId || ''})
        const res = await fetch('/api/reviews/eligibility?'+params,{
          headers:{Authorization:'Bearer '+session.access_token},signal:controller.signal,
        })
        const data = res.ok && await res.json()
        if (!controller.signal.aborted) setCanReview(data?.canReview===true)
      } catch { /* Keep posting disabled until eligibility is confirmed. */ }
    }
    void check()
    return ()=>controller.abort()
  },[signedIn,sellerId,id,isOwner,product])

  const back = () => window.history.length>1 ? router.back() : router.replace('/products')
  if (loading) return <div className="pd-state" role="status">Загрузка товара…</div>
  if (!product) return <div className="pd-state" role="status">
    <h1>{failed?'Не удалось загрузить товар':'Товар не найден'}</h1>
    {failed && <button onClick={()=>{setLoading(true);void fetchProduct()}}>Повторить</button>}
    <Link href="/products">В каталог</Link>
  </div>
  const path = '/products/'+product.id
  const login = () => router.push(loginUrl(path))
  const call = signedIn ? phoneLink(seller?.phone) : ''
  const delivery = deliveryLabel(seller)
  const shop = seller?.full_name?.trim() || 'Магазин'
  const rating = Number(seller?.seller_rating)
  const category = [product.category_ref?.name || product.category,product.subcategory_ref?.name].filter(Boolean).join(' / ')
  const share = async () => {
    const url = new URL(path,window.location.origin).href
    try {
      if (navigator.share) await navigator.share({title:product.name,url})
      else { await navigator.clipboard.writeText(url); setShareState('Ссылка скопирована') }
    } catch (e) {
      if ((e as Error).name!=='AbortError') setShareState(url)
    }
  }

  return (
    <div className="pd-page">
    <Navbar/>
    <div className="pd-top">
      <button onClick={back} aria-label="Назад"><ArrowLeftIcon size={21}/></button>
      <span>Товар</span>
      <button onClick={share} aria-label="Поделиться"><Share2 size={20}/></button>
    </div>
    {shareState && <div className="pd-share" role="status">{shareState}<button onClick={()=>setShareState('')} aria-label="Скрыть"><X size={16}/></button></div>}
    <ProductGallery images={product.images} name={product.name}/>
    <section className="pd-summary">
      {category && <p className="pd-category">{category}</p>}
      <h1>{product.name}</h1>
      <div className="pd-line">
        <strong className="pd-price">{cardPrice(product.price)}</strong>
        <span className="pd-stock" data-ready={cardStock(product)==='В наличии'}>{detailStock(product)}</span>
      </div>
      {failed && <button className="pd-link" onClick={()=>void fetchProduct()}>Не удалось обновить товар. Повторить</button>}
    </section>
    <section className="pd-panel">
      {seller && sellerId ? <GuestAwareProfileLink profileId={sellerId} className="pd-shop">
        <span className="pd-avatar">{seller.avatar_url && !avatarFailed ?
          <Image src={seller.avatar_url} unoptimized alt="" width={46} height={46} onError={()=>setAvatarFailed(true)}/> : shop.slice(0,1).toUpperCase()}</span>
        <span><b>{shop}</b><span className="pd-meta">{rating>0 && <><Star size={14} fill="#e7a12c" color="#e7a12c"/>{rating.toFixed(1)} · </>}{seller.city || 'Перейти в магазин'}</span></span>
        <ChevronRight size={19}/>
      </GuestAwareProfileLink> : <p>Информация о магазине недоступна</p>}
      {isOwner ? <Link href={path+'/edit'} className="pd-action"><Pencil size={17}/>Редактировать товар</Link> :
        seller && sellerId && <div className="pd-actions">
          <button className="pd-action" onClick={()=>user ? setShowChatModal(true) : login()}>
            <MessageCircle size={18}/>Написать продавцу
          </button>
          {call ? <a href={call} aria-label="Позвонить продавцу"><Phone size={19}/></a> :
            !user && <button aria-label="Войти для звонка" onClick={login}><Phone size={19}/></button>}
        </div>}
      {seller && (seller.store_address || seller.work_hours || delivery) && <dl className="pd-info">
        {seller.store_address && <div><dt><MapPin size={17}/>Адрес</dt><dd>{seller.store_address}</dd></div>}
        {seller.work_hours && <div><dt><Clock size={17}/>График</dt><dd>{seller.work_hours}</dd></div>}
        {delivery && <div><dt><Truck size={17}/>Доставка</dt><dd>{delivery}</dd></div>}
      </dl>}
    </section>
    {product.description?.trim() && <section className="pd-panel"><h2>Описание</h2><p className="pd-copy">{product.description}</p></section>}
    <ProductWork key={product.id} productId={product.id} role={user?.role} city={user?.city}
      rule={product.category_id===product.category_ref?.id && product.subcategory_id===product.subcategory_ref?.id
        ? workRule(product.category_ref,product.subcategory_ref) : undefined}/>
    <section className="pd-panel" id="product-reviews">
      <div className="pd-line"><h2>Отзывы о товаре{reviewTotal!=null ? ' · '+reviewTotal : ''}</h2>
        {user && !isOwner && canReview && !showReviewForm &&
          <button className="pd-link" onClick={()=>{setEditingReview(null);setShowReviewForm(true)}}>Оставить отзыв</button>}
      </div>
      {reviewTotal && Number(product.rating)>0 ? <p className="pd-meta"><Star size={15} fill="#e7a12c" color="#e7a12c"/>{Number(product.rating).toFixed(1)} из 5</p> : null}
      {!reviewsLoading && !reviewError && reviewTotal===0 && <p className="pd-muted">Пока нет отзывов</p>}
        {showReviewForm && sellerId && user && !isOwner && canReview && (
          <div className="mb-4">
            <ReviewForm
              targetId={product.id}
              targetType="product"
              sellerId={sellerId}
              currentUserId={user.id}
              existingReview={editingReview}
              onSuccess={() => {
                setShowReviewForm(false)
                setEditingReview(null)
                fetchProductReviews()
                fetchProduct()
              }}
              onCancel={() => {
                setShowReviewForm(false)
                setEditingReview(null)
              }}
            />
          </div>
        )}

        {productReviews.length > 0 && (
          <div className="space-y-3 mb-4 border-t border-[#f0f0f0] pt-3">
            {productReviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                reviewType="product"
                currentUser={user}
                onReply={(reviewId) => setReplyingToReview(replyingToReview === reviewId ? null : reviewId)}
                onEdit={canReview ? (review) => {
                  setEditingReview(review)
                  setShowReviewForm(true)
                } : undefined}
                onDelete={async (reviewId) => {
                  if (!confirm('Удалить отзыв?')) return
                  try {
                    const { error } = await supabase.from('product_reviews').delete().eq('id', reviewId)
                    if (error) throw error
                    fetchProductReviews()
                    fetchProduct()
                  } catch (e) {
                    console.error(e)
                    alert('Ошибка при удалении')
                  }
                }}
              />
            ))}
            {replyingToReview && user && (
              <ReviewReplyForm
                reviewId={replyingToReview}
                reviewType="product"
                currentUserId={user.id}
                onSuccess={() => {
                  setReplyingToReview(null)
                  fetchProductReviews()
                }}
                onCancel={() => setReplyingToReview(null)}
              />
            )}
          </div>
        )}


      {reviewsLoading ? <p role="status" className="pd-muted">Загрузка отзывов…</p> :
        reviewError ? <button className="pd-link" onClick={()=>void fetchProductReviews(productReviews.length)}>Не удалось загрузить отзывы. Повторить</button> :
        productReviews.length < (reviewTotal || 0) && <button className="pd-link" onClick={()=>void fetchProductReviews(productReviews.length)}>Показать ещё отзывы</button>}
    </section>
    <section className="pd-panel">
        {product && (
          <ProductComments
            productId={product.id}
            currentUser={user}
            sellerId={sellerId}
            openReplyToId={replyTo || undefined}
          />
        )}
      </section>

      {product && seller?.id && user && (
        <ProductChatModal key={[user.id,seller.id,product.id].join(":")}
          isOpen={showChatModal}
          onClose={() => setShowChatModal(false)}
          product={{
            id: product.id,
            name: product.name,
            price: product.price,
            images: product.images,
          }}
          seller={{
            id: seller.id,
            full_name: seller.full_name,
            avatar_url: seller.avatar_url,
          }}
        />
      )}
    </div>
  )
}

