'use client'

import { useState, useRef, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { supabase } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import { ArrowLeft, Image as ImageIcon, X } from '@/components/icons'
import FilterIcon from '@/components/catalog/FilterIcon'
import { iconPathFromSuggestion } from '@/lib/catalog-icons'
import Link from 'next/link'
import OrderPaymentModal from '@/components/OrderPaymentModal'
import OrderLocationPicker from '@/components/OrderLocationPicker'
import {
  MIN_ORDER_DESCRIPTION_LENGTH,
  MIN_ORDER_TITLE_LENGTH,
  validateOrderFields,
} from '@/lib/order-validation'
import { trackFunnel } from '@/lib/track-funnel'
import { loginUrl } from '@/lib/guest-access'
import { PLANNER_ORDER_STORAGE_KEY } from '@/components/planner/planner-estimate'

const MIN_DESCRIPTION_LENGTH = MIN_ORDER_DESCRIPTION_LENGTH

const TITLE_EXAMPLES = [
  'Ремонт кухни под ключ',
  'Замена смесителя в ванной',
  'Установка розеток в комнате',
  'Поклейка обоев в спальне',
]

const DESCRIPTION_HINTS = [
  'Что нужно сделать и в каком объёме',
  'Адрес или район (если ещё не указали на карте)',
  'Желаемые сроки и примерный бюджет',
  'Есть ли материалы или нужна закупка',
]

type OrderPaymentSettings = {
  paymentOrderPublicationEnabled: boolean
  orderPublicationPriceRub: number
  tinkoffReady: boolean
}

function NewOrderForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const masterId = searchParams.get('master')
  const prefilledTitle = searchParams.get('title') ?? searchParams.get('q') ?? ''
  const prefilledService = searchParams.get('service') ?? ''
  const prefilledDomain = searchParams.get('domain') ?? ''

  const [title, setTitle] = useState(prefilledTitle)
  const [description, setDescription] = useState(searchParams.get('q') ?? '')
  const [category, setCategory] = useState('')
  const [selectedServiceId, setSelectedServiceId] = useState(prefilledService)
  const [selectedServiceLabel, setSelectedServiceLabel] = useState('')
  const [orderDomain, setOrderDomain] = useState(prefilledDomain)
  const [orderSuggestions, setOrderSuggestions] = useState<Array<{ id: string; name: string; path?: string; type: string; category_id?: string | null; subcategory_id?: string | null; service_id?: string | null; domain?: string | null; label?: string }>>([])
  const [orderClarify, setOrderClarify] = useState(false)
  const [matchPreview, setMatchPreview] = useState<{ total: number; names: string[] } | null>(null)
  const [floorHint, setFloorHint] = useState(false)
  const [location, setLocation] = useState<{ city: string; address: string } | null>(null)
  const [budget, setBudget] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>([])
  const [loadingCategories, setLoadingCategories] = useState(true)
  const [paymentSettings, setPaymentSettings] = useState<OrderPaymentSettings>({
    paymentOrderPublicationEnabled: true,
    orderPublicationPriceRub: 200,
    tinkoffReady: false,
  })

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        setLoadingCategories(true)
        const { data, error } = await supabase
          .from('categories')
          .select('id, name, slug')
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true })

        if (error) {
          console.error('Error fetching categories:', error)
          setCategories([])
        } else {
          const list = (data || []) as Array<{ id: string; name: string; slug: string }>
          setCategories(list)
          const categoryParam = searchParams.get('category')
          if (categoryParam) {
            const found = list.find((c) => c.id === categoryParam || c.name === categoryParam)
            if (found) setCategory(found.name)
          }
        }
      } catch (error) {
        console.error('Error fetching categories:', error)
        setCategories([])
      } finally {
        setLoadingCategories(false)
      }
    }

    if (user) {
      fetchCategories()
    }
  }, [user, searchParams])

  useEffect(() => {
    fetch('/api/payment/order-settings')
      .then((r) => r.json())
      .then((data) => {
        setPaymentSettings({
          paymentOrderPublicationEnabled: data.paymentOrderPublicationEnabled !== false,
          orderPublicationPriceRub:
            typeof data.orderPublicationPriceRub === 'number' && data.orderPublicationPriceRub > 0
              ? data.orderPublicationPriceRub
              : 200,
          tinkoffReady: data.tinkoffReady === true,
        })
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PLANNER_ORDER_STORAGE_KEY)
      if (!raw) return
      const data = JSON.parse(raw) as { title?: string; description?: string; budget?: number }
      if (data.title && !prefilledTitle) setTitle(data.title)
      if (typeof data.description === 'string' && data.description.trim()) setDescription(data.description)
      if (typeof data.budget === 'number' && data.budget > 0) setBudget(String(data.budget))
      sessionStorage.removeItem(PLANNER_ORDER_STORAGE_KEY)
    } catch {
      /* ignore */
    }
  }, [prefilledTitle])

  useEffect(() => {
    if (!authLoading && !user) {
      router.push(loginUrl('/orders/new'))
    }
  }, [authLoading, user, router])

  useEffect(() => {
    const source = `${title} ${description}`.trim()
    setFloorHint(/этаж/i.test(source))
    if (source.length < 2) {
      setOrderSuggestions([])
      setOrderClarify(false)
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      const domainParam = orderDomain ? `&domain=${encodeURIComponent(orderDomain)}` : ''
      fetch(`/api/autocomplete?q=${encodeURIComponent(source)}&for=search${domainParam}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((data) => {
          setOrderSuggestions(data.suggestions || [])
          setOrderClarify(!!data.clarify)
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setOrderSuggestions([])
        })
    }, 300)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [title, description, orderDomain])

  useEffect(() => {
    if (!selectedServiceId && !title.trim()) {
      setMatchPreview(null)
      return
    }
    const params = new URLSearchParams()
    if (title.trim()) params.set('q', title.trim())
    if (selectedServiceId) params.set('service', selectedServiceId)
    if (orderDomain) params.set('domain', orderDomain)
    fetch(`/api/orders/match-preview?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return
        setMatchPreview({
          total: data.total || 0,
          names: (data.masters || []).map((m: { full_name?: string | null }) => m.full_name || 'Мастер').slice(0, 5),
        })
      })
      .catch(() => setMatchPreview(null))
  }, [selectedServiceId, title, orderDomain])

  const descriptionOk = description.trim().length >= MIN_DESCRIPTION_LENGTH
  const descriptionCharsLeft = MIN_DESCRIPTION_LENGTH - description.trim().length

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-primary">
        <div className="text-base text-text-secondary">Загрузка...</div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).slice(0, 10)
      setFiles((prev) => [...prev, ...newFiles].slice(0, 10))
    }
  }

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const uploadOrderImages = async (): Promise<string[]> => {
    if (!user || files.length === 0) return []
    const uploadResults = await Promise.allSettled(
      files.map(async (file, idx) => {
        const ext = file.name.split('.').pop()
        const path = `${user.id}/orders/${Date.now()}-${idx}.${ext || 'jpg'}`
        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(path, file, { cacheControl: '3600', upsert: false })
        if (uploadError) {
          console.warn(`Failed to upload image ${idx + 1}:`, uploadError.message)
          return null
        }
        const { data } = supabase.storage.from('product-images').getPublicUrl(path)
        return data.publicUrl
      })
    )
    return uploadResults
      .map((result) => (result.status === 'fulfilled' ? result.value : null))
      .filter((url): url is string => url !== null)
  }

  const parseBudgetNum = (): number | null => {
    if (!budget.trim()) return null
    const budgetNum = parseFloat(budget.replace(/\s/g, '').replace(',', '.'))
    if (!isNaN(budgetNum) && budgetNum > 0) return budgetNum
    return null
  }

  const buildDescription = (): string => {
    let text = description.trim()
    if (masterId) {
      text += `\n\n[Мастер из профиля: /profile/${masterId}]`
    }
    return text
  }

  const createOrder = async () => {
    if (!user) return

    setSaving(true)
    try {
      let imageUrls: string[] = []
      if (files.length > 0) {
        try {
          imageUrls = await uploadOrderImages()
        } catch (err: unknown) {
          console.warn('Image upload process failed:', err)
        }
      }

      const orderData: Record<string, unknown> = {
        client_id: user.id,
        title: title.trim(),
        description: buildDescription(),
        category,
        location: location?.address?.trim() || '',
        status: 'open',
        images: imageUrls,
      }

      if (location?.city?.trim()) {
        orderData.city = location.city.trim()
      }

      const b = parseBudgetNum()
      if (b != null) orderData.budget = b

      const { data: newOrder, error: orderError } = await supabase
        .from('orders')
        .insert(orderData)
        .select()
        .single()

      if (orderError) throw orderError

      void trackFunnel('create_order', { orderId: newOrder.id })
      router.push(`/orders/${newOrder.id}`)
    } catch (error: unknown) {
      console.error('Error creating order:', error)
      const message = error instanceof Error ? error.message : 'Ошибка при создании заказа'
      alert(message)
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return

    const validated = validateOrderFields({ title, description, category })
    if (!validated.ok) {
      alert(validated.error)
      return
    }

    if (!location?.city?.trim() || !location?.address?.trim()) {
      alert('Пожалуйста, укажите город и адрес')
      return
    }

    // Монетизация: публикация заказа всегда через экран оплаты (для любой роли)
    if (!paymentSettings.paymentOrderPublicationEnabled) {
      await createOrder()
      return
    }
    setShowPaymentModal(true)
  }

  const handleConfirmPayment = async () => {
    if (!user) return

    if (paymentSettings.tinkoffReady) {
      setSaving(true)
      try {
        const imageUrls = await uploadOrderImages()
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token
        if (!token) {
          alert('Войдите в аккаунт')
          return
        }
        const budgetNum = parseBudgetNum()
        const res = await fetch('/api/payments/tinkoff/create-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            description: buildDescription(),
            category,
            location: { city: location!.city.trim(), address: location!.address.trim() },
            budget: budgetNum,
            imageUrls,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Не удалось создать сессию оплаты')

        void trackFunnel('pay_publish', { sessionId: data.sessionId })

        const res2 = await fetch('/api/payments/tinkoff/init', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ sessionId: data.sessionId }),
        })
        const initData = await res2.json()
        if (!res2.ok || !initData.paymentUrl) {
          throw new Error(initData.error || 'Не удалось открыть оплату')
        }
        setShowPaymentModal(false)
        window.location.href = initData.paymentUrl
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Ошибка оплаты'
        alert(message)
      } finally {
        setSaving(false)
      }
      return
    }

    setShowPaymentModal(false)
    await createOrder()
  }

  return (
    <div className="min-h-screen bg-bg-primary pb-20">
      <Navbar />
      <div className="container mx-auto px-4 py-6">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center gap-4 mb-6">
            <Link
              href="/orders"
              className="p-2 hover:bg-bg-secondary rounded-md transition-colors"
            >
              <ArrowLeft size={24} className="text-text-secondary" />
            </Link>
            <h1 className="text-2xl font-semibold text-graphite-secondary tracking-tight">
              Создать заказ
            </h1>
          </div>

          {masterId && (
            <div className="mb-4 rounded-xl bg-[#fff1f2] border border-[#fecdd3] px-4 py-3 text-sm text-[#1c1c1e]">
              Заказ для мастера из профиля. Опишите задачу — мастера категории получат уведомление.
            </div>
          )}

          {paymentSettings.paymentOrderPublicationEnabled && (
            <div className="mb-4 rounded-xl bg-[#fff8f0] border border-[#f5d0a9] px-4 py-3 text-sm text-[#1c1c1e]">
              Публикация заказа —{' '}
              <span className="font-semibold text-brand-accent">
                {paymentSettings.orderPublicationPriceRub.toLocaleString('ru-RU')} ₽
              </span>
              . Оплата обязательна для всех ролей (клиент, мастер, продавец).
            </div>
          )}

          <form onSubmit={handleSubmit} className="card space-y-6">
            <div>
              <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                Название заказа *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={MIN_ORDER_TITLE_LENGTH}
                className="input"
                placeholder="Например: Ремонт кухни"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {TITLE_EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setTitle(example)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-[#f2f2f7] text-[#555] border border-[#e5e5ea] hover:border-brand-accent hover:text-brand-accent transition-colors"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                Описание *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={MIN_DESCRIPTION_LENGTH}
                className="textarea"
                rows={6}
                placeholder="Опишите задачу: что сделать, объём работ, материалы, сроки. Чем подробнее — тем точнее отклики мастеров."
              />
              <div className="flex items-center justify-between mt-1.5">
                <p className={`text-xs ${descriptionOk ? 'text-[#22a85e]' : 'text-text-muted'}`}>
                  {descriptionOk
                    ? 'Описание достаточно подробное'
                    : `Ещё ${descriptionCharsLeft} симв. — добавьте детали`}
                </p>
                <span className="text-xs text-text-muted">
                  {description.trim().length}/{MIN_DESCRIPTION_LENGTH}+
                </span>
              </div>
              <ul className="mt-2 space-y-1">
                {DESCRIPTION_HINTS.map((hint) => (
                  <li key={hint} className="text-xs text-text-muted flex items-start gap-1.5">
                    <span className="text-brand-accent mt-0.5">•</span>
                    {hint}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                Категория заказа *
              </label>
              {loadingCategories ? (
                <div className="input text-text-secondary">Загрузка категорий...</div>
              ) : (
                <div className="flex items-center gap-2">
                  {category ? <FilterIcon path={[category]} size={28} className="text-slate-500" /> : null}
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  required
                  className="input"
                >
                  <option value="">Выберите категорию</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                </div>
              )}
              <p className="text-xs text-text-muted mt-1">
                Выберите категорию заказа. Пока в заказе хранится название категории; точная услуга проверяется отдельно и не публикуется без вашего подтверждения.
              </p>
              {orderClarify && !orderDomain && (
                <div className="mt-3">
                  <p className="text-sm font-medium text-graphite-secondary mb-2">Где нужен мастер?</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setOrderDomain('home')} className="rounded-full border px-3 py-1.5 text-xs">
                      Дома или в офисе
                    </button>
                    <button type="button" onClick={() => setOrderDomain('auto')} className="rounded-full border px-3 py-1.5 text-xs">
                      В автомобиле
                    </button>
                  </div>
                </div>
              )}
              {selectedServiceLabel && (
                <p className="text-xs text-graphite-secondary mt-2">
                  Выбрана услуга: {selectedServiceLabel}{' '}
                  <button type="button" className="underline" onClick={() => { setSelectedServiceId(''); setSelectedServiceLabel('') }}>
                    изменить
                  </button>
                </p>
              )}
              {orderSuggestions.length > 0 && (
                <ul className="mt-2 border border-border-light rounded-xl overflow-hidden">
                  {orderSuggestions.slice(0, 6).map((item) => (
                    <li key={`${item.type}-${item.id}`}>
                      <button
                        type="button"
                        className="w-full min-h-11 text-left px-3 py-2 hover:bg-bg-secondary flex items-center gap-2"
                        onClick={() => {
                          if (item.type === 'clarify' && item.domain) {
                            setOrderDomain(item.domain)
                            return
                          }
                          if (item.service_id) setSelectedServiceId(item.service_id)
                          setSelectedServiceLabel(item.label || item.name)
                          const catName = categories.find((c) => c.id === item.category_id)?.name
                          if (catName) setCategory(catName)
                        }}
                      >
                        {item.type !== 'clarify' ? (
                          <FilterIcon path={iconPathFromSuggestion(item)} size={24} className="text-slate-500" />
                        ) : null}
                        <span className="min-w-0">
                          <span className="block text-sm">{item.name}</span>
                          <span className="block text-[11px] text-text-muted">{item.path || ''}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {floorHint && (
                <p className="text-xs text-text-muted mt-2">В описании указан этаж. Проверьте, что он сохранён в тексте заказа.</p>
              )}
              {matchPreview && (
                <p className="text-xs text-text-muted mt-2">
                  Тестовый подбор без публикации: {matchPreview.total} мастер(ов)
                  {matchPreview.names.length > 0 ? ` — ${matchPreview.names.join(', ')}` : ''}.
                </p>
              )}
            </div>

            <OrderLocationPicker value={location} onChange={setLocation} />

            <div>
              <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                Бюджет (₽)
              </label>
              <input
                type="text"
                value={budget}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d,.\s]/g, '')
                  setBudget(value)
                }}
                className="input"
                placeholder="Например: 50 000"
              />
              <p className="text-xs text-text-muted mt-1">
                Укажите примерный бюджет или оставьте пустым для обсуждения с мастером
              </p>
            </div>

            <div>
              <label className="block text-sm font-semibold text-graphite-secondary mb-2">
                Фотографии (до 10 шт.)
              </label>
              <div className="space-y-3">
                {files.length > 0 && (
                  <div className="grid grid-cols-3 gap-3">
                    {files.map((file, index) => (
                      <div key={index} className="relative group">
                        <img
                          src={URL.createObjectURL(file)}
                          alt={`Preview ${index + 1}`}
                          className="w-full h-32 object-cover rounded-md border border-border-color"
                        />
                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-4 border-2 border-dashed border-border-color rounded-md hover:border-brand-accent hover:text-brand-accent transition-colors flex items-center justify-center gap-2"
                >
                  <ImageIcon size={20} />
                  <span>Добавить фотографии</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Link href="/orders" className="btn btn-outline flex-1">
                Отмена
              </Link>
              <button type="submit" disabled={saving || !descriptionOk} className="btn btn-primary flex-1">
                {saving
                  ? 'Создание...'
                  : paymentSettings.paymentOrderPublicationEnabled
                    ? `Далее · ${paymentSettings.orderPublicationPriceRub.toLocaleString('ru-RU')} ₽`
                    : 'Создать заказ'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <OrderPaymentModal
        isOpen={showPaymentModal}
        onClose={() => {
          if (saving) return
          setShowPaymentModal(false)
        }}
        priceRub={paymentSettings.orderPublicationPriceRub}
        loading={saving}
        tinkoffReady={paymentSettings.tinkoffReady}
        onConfirmPaid={handleConfirmPayment}
      />
    </div>
  )
}

export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-bg-primary">
          <div className="text-base text-text-secondary">Загрузка...</div>
        </div>
      }
    >
      <NewOrderForm />
    </Suspense>
  )
}
