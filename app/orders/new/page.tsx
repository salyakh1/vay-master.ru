'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Camera, Check, MapPin, X } from 'lucide-react'
import { useAuth } from '@/app/providers'
import { supabase } from '@/lib/supabase'
import Navbar from '@/components/Navbar'
import OrderPaymentModal from '@/components/OrderPaymentModal'
import OrderPicker, { useOrderTree } from '@/components/orders/OrderPicker'
import {
  MIN_ORDER_DESCRIPTION_LENGTH,
  MIN_ORDER_TITLE_LENGTH,
  validateOrderFields,
} from '@/lib/order-validation'
import {
  initialSelection,
  MAX_ORDER_PHOTOS,
  orderBudget,
  orderSelection,
  type Selection,
} from '@/lib/order-catalog'
import { trackFunnel } from '@/lib/track-funnel'
import {uuid} from '@/lib/product-editor'
import { loginUrl } from '@/lib/guest-access'
import { PLANNER_ORDER_STORAGE_KEY } from '@/components/planner/planner-estimate'
import '../orders.css'

type Settings = {
  paymentOrderPublicationEnabled: boolean
  orderPublicationPriceRub: number
  tinkoffReady: boolean
}

function Preview({ file, remove, index }: { file: File; remove: () => void; index: number }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <div className="vo-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={`Фото ${index + 1}`} />}
      <button type="button" onClick={remove} aria-label={`Удалить фото ${index + 1}`}>
        <X size={17} />
      </button>
    </div>
  )
}

function NewOrderForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { user, loading } = useAuth()
  const fromProducts=params.get('from')==='products'
  const source=fromProducts?params.get('productId'):null
  const [material,remember]=useState('')
  useEffect(()=>{
    let alive=true
    remember('')
    if(user?.id && uuid(source)){
      void supabase.from('products').select('name').eq('id',source).maybeSingle().then(({data,error})=>{
        if(alive&&!error&&data?.name)remember(data.name)
      })
    }
    return ()=>{alive=false}
  },[source,user?.id])
  const master = params.get('master')
  const seed = params.get('title') || params.get('q') || params.get('problem') || ''
  const [title, setTitle] = useState(seed)
  const [description, setDescription] = useState('')
  const catalog = useOrderTree()
  const [selection, setSelection] = useState<Selection | null>(null)
  const value = selection ?? initialSelection(catalog.tree, params.get('category'), params.get('subcategory'))
  const { category, subcategory } = orderSelection(catalog.tree, value)
  const [city, setCity] = useState('')
  const [address, setAddress] = useState('')
  const [budget, setBudget] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [warning, warn] = useState('')
  const [error, fail] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [settingsError, setSettingsError] = useState(false)
  const [attempt, retry] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const uploading = useRef(false)
  const uploaded = useRef(new WeakMap<File, string>())
  const paid = settings?.paymentOrderPublicationEnabled
  const price = settings?.orderPublicationPriceRub?.toLocaleString('ru-RU')
  const left = MIN_ORDER_DESCRIPTION_LENGTH - description.trim().length
  const tokens = title.toLowerCase().split(/[^а-яёa-z0-9]+/)
  const hints =
    !subcategory && !category
      ? catalog.tree.flatMap((row) =>
          row.children
            .filter(
              (sub) =>
                sub.name.length >= 4 &&
                (tokens.includes(sub.name.toLowerCase()) ||
                  (sub.name === 'Ламинат' && tokens.includes('ламината'))),
            )
            .map((sub) => ({ row, sub })),
        )
      : []
  const suggestion = hints.length === 1 ? hints[0] : null

  useEffect(() => {
    if (loading || user) return
    const keep = new URLSearchParams()
    for (const key of ['title', 'q', 'category', 'subcategory', 'problem', 'master','from','productId']) {
      const v = params.get(key)
      if (v) keep.set(key, v)
    }
    router.replace(loginUrl('/orders/new' + (keep.toString() ? '?' + keep.toString() : '')))
  }, [loading, user, router, params])
  useEffect(() => {
    let active = true
    setSettingsError(false)
    fetch('/api/payment/order-settings')
      .then((r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data) => {
        if (
          typeof data.paymentOrderPublicationEnabled !== 'boolean' ||
          (data.paymentOrderPublicationEnabled && !(data.orderPublicationPriceRub > 0))
        )
          throw new Error()
        if (active) setSettings(data)
      })
      .catch(() => {
        if (active) setSettingsError(true)
      })
    return () => {
      active = false
    }
  }, [attempt])
  useEffect(() => {
    try {
      if(fromProducts)return
      const raw = sessionStorage.getItem(PLANNER_ORDER_STORAGE_KEY)
      if (!raw) return
      const data = JSON.parse(raw)
      if (data.title && !seed) setTitle(data.title)
      if (typeof data.description === 'string') setDescription(data.description)
      if (typeof data.budget === 'number' && data.budget > 0) setBudget(String(data.budget))
      sessionStorage.removeItem(PLANNER_ORDER_STORAGE_KEY)
    } catch {
      /* optional planner data */
    }
  }, [seed,fromProducts])

  function addPhotos(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files || [])
    event.target.value = ''
    const valid = chosen.filter(
      (f) => f.type.startsWith('image/') && f.type !== 'image/svg+xml' && f.size > 0,
    )
    const free = MAX_ORDER_PHOTOS - files.length
    warn(
      valid.length !== chosen.length
        ? 'Можно добавить только фотографии.'
        : valid.length > free
          ? 'Максимум 3 фото. Лишние снимки не добавлены.'
          : '',
    )
    setFiles([...files, ...valid.slice(0, free)])
  }

  async function upload(userId: string) {
    const urls: string[] = []
    for (const file of files) {
      const cached = uploaded.current.get(file)
      if (cached) {
        urls.push(cached)
        continue
      }
      const ext =
        file.name
          .split('.')
          .pop()
          ?.replace(/[^a-z0-9]/gi, '') || 'jpg'
      const path = `${userId}/orders/${crypto.randomUUID()}.${ext}`
      const bucket = supabase.storage.from('product-images')
      const { error } = await bucket.upload(path, file, { cacheControl: '3600', upsert: false })
      if (error)
        throw new Error(`Фото ${urls.length + 1} не загрузилось. Повторите попытку или удалите снимок.`)
      const url = bucket.getPublicUrl(path).data.publicUrl
      uploaded.current.set(file, url)
      urls.push(url)
    }
    return urls
  }

  async function publish(confirmed = false) {
    if (!user || !settings || uploading.current) return
    fail('')
    if (title.trim().length < MIN_ORDER_TITLE_LENGTH) return fail('Введите название от 5 символов.')
    if (!category || !subcategory) return fail('Выберите категорию и подкатегорию заказа.')
    if (!description.trim()) return fail('Опишите задачу, минимум 30 символов.')
    const checked = validateOrderFields({ title, description, category: category.name })
    if (!checked.ok) return fail(checked.error)
    if (!city.trim() || !address.trim()) return fail('Укажите город и адрес.')
    const amount = orderBudget(budget)
    if (Number.isNaN(amount))
      return fail('Укажите положительный бюджет до 99 999 999,99 ₽ или оставьте поле пустым.')
    if (paid && !confirmed) {
      setConfirm(true)
      return
    }
    uploading.current = true
    setSaving(true)
    try {
      const imageUrls = await upload(user.id)
      const fields = {
        title: checked.title,
        description: checked.description + (master ? `\n\n[Мастер из профиля: /profile/${master}]` : ''),
        category: category.name,
        category_id: category.id,
        subcategory_id: subcategory.id,
        budget: amount,
      }
      if (paid && settings.tinkoffReady) {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session?.access_token) throw new Error('Войдите в аккаунт повторно.')
        const post = async (path: string, body: unknown) => {
          const res = await fetch('/api/payments/tinkoff/' + path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify(body),
          })
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || 'Не удалось открыть оплату.')
          return data
        }
        const { sessionId } = await post('create-session', {
          ...fields,
          location: { city: city.trim(), address: address.trim() },
          imageUrls,
        })
        void trackFunnel('pay_publish', { sessionId })
        const { paymentUrl } = await post('init', { sessionId })
        if (!paymentUrl) throw new Error('Не удалось открыть оплату.')
        window.location.assign(paymentUrl)
      } else {
        const { data, error } = await supabase
          .from('orders')
          .insert({
            ...fields,
            client_id: user.id,
            location: address.trim(),
            city: city.trim(),
            status: 'open',
            images: imageUrls,
          })
          .select('id')
          .single()
        if (error || !data)
          throw new Error('Не удалось опубликовать заказ. Проверьте данные и попробуйте ещё раз.')
        void trackFunnel('create_order', { orderId: data.id })
        router.replace('/orders/' + data.id)
      }
    } catch (e) {
      setConfirm(false)
      fail(e instanceof Error ? e.message : 'Не удалось создать заказ.')
      uploading.current = false
      setSaving(false)
    }
  }
  if (!user) return null
  return (
    <div className="vo">
      <Navbar />
      <div className="vo-heading">
        <Link href="/orders" className="vo-square" aria-label="Назад к заказам">
          <ArrowLeft size={21} />
        </Link>
        <h1>Новый заказ</h1>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void publish()
        }}
        noValidate
      >
        <fieldset className="vo-stack" disabled={saving}>
          {fromProducts && <div className="vo-box vo-stack">
            <strong>Заказ на работу</strong>
            {material&&<p>Товар · {material}</p>}
            <p>Проверьте направление, опишите задачу и укажите бюджет работы. Цена товара в бюджет не входит.</p>
            {material&&!description.includes(material)&&<button type="button" className="vo-hint-button"
              onClick={()=>setDescription(prev=>[prev.trim(),'Товар — '+material].filter(Boolean).join('\n'))}>
              Добавить название товара в описание</button>}
            {uuid(source)&&<Link href={'/products/'+source} className="vo-back">Вернуться к товару</Link>}
          </div>}
          {master && (
            <div className="vo-box vo-hint">Заказ будет виден и другим мастерам этой подкатегории.</div>
          )}
          <div className="vo-box vo-stack">
            <label className="vo-field">
              Название заказа
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например, уложить ламинат"
                required
                minLength={MIN_ORDER_TITLE_LENGTH}
              />
            </label>
            <div className="vo-field">
              Категория и подкатегория
              <OrderPicker catalog={catalog} value={value} onChange={setSelection} />
              {suggestion && (
                <button
                  className="vo-hint-button"
                  type="button"
                  onClick={() =>
                    setSelection({ categoryId: suggestion.row.id, subcategoryId: suggestion.sub.id })
                  }
                >
                  <Check size={16} />
                  Выбрать «{suggestion.row.name} → {suggestion.sub.name}»
                </button>
              )}
            </div>
            <label className="vo-field">
              Описание
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                minLength={MIN_ORDER_DESCRIPTION_LENGTH}
                placeholder="Какой объём работ? Есть ли материалы? Когда нужно закончить?"
              />
              <small className="vo-hint">
                {left > 0
                  ? description.trim()
                    ? `Добавьте ещё ${left} симв.`
                    : 'Минимум 30 символов'
                  : 'Описание заполнено'}
              </small>
            </label>
            <div className="vo-field">
              <div className="vo-row">
                <span>
                  Фотографии <small className="vo-hint">· необязательно</small>
                </span>
                <small>
                  {files.length} / {MAX_ORDER_PHOTOS}
                </small>
              </div>
              <div className="vo-photos">
                {files.map((file, i) => (
                  <Preview
                    key={i}
                    file={file}
                    index={i}
                    remove={() => {
                      setFiles(files.filter((_, j) => j !== i))
                      warn('')
                    }}
                  />
                ))}
                {files.length < MAX_ORDER_PHOTOS && (
                  <button type="button" className="vo-add" onClick={() => input.current?.click()}>
                    <Camera size={22} />
                    {files.length ? 'Добавить' : 'Добавить до 3 фото'}
                  </button>
                )}
                <input ref={input} type="file" hidden accept="image/*" multiple onChange={addPhotos} />
              </div>
              {warning && (
                <small role="status" className="vo-error">
                  {warning}
                </small>
              )}
            </div>
          </div>
          <div className="vo-box vo-stack">
            <h2 className="vo-inline">
              <MapPin size={19} />
              Место и бюджет
            </h2>
            <label className="vo-field">
              Город
              <input
                autoComplete="address-level2"
                placeholder="Ваш город"
                value={city}
                required
                onChange={(e) => setCity(e.target.value)}
              />
            </label>
            <label className="vo-field">
              Адрес
              <input
                placeholder="Улица, дом или район"
                value={address}
                required
                onChange={(e) => setAddress(e.target.value)}
              />
              <small className="vo-hint">Адрес виден в заказе. Квартиру и код двери сообщите в чате.</small>
            </label>
            <label className="vo-field">
              Бюджет, ₽ · необязательно
              <input
                inputMode="decimal"
                placeholder="По договорённости"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </label>
          </div>
          {error && (
            <div role="alert" className="vo-error">
              {error}
            </div>
          )}
          {settingsError ? (
            <button type="button" className="vo-error" onClick={() => retry((n) => n + 1)}>
              Не удалось узнать условия публикации. Повторить
            </button>
          ) : (
            <button disabled={!settings || saving} type="submit" className="vo-primary">
              {saving
                ? 'Отправляем…'
                : !settings
                  ? 'Загружаем…'
                  : paid
                    ? `Далее · публикация ${price} ₽`
                    : 'Опубликовать заказ'}
            </button>
          )}
        </fieldset>
      </form>
      {settings && (
        <OrderPaymentModal
          isOpen={confirm}
          onClose={() => {
            if (!saving) setConfirm(false)
          }}
          priceRub={settings.orderPublicationPriceRub}
          loading={saving}
          tinkoffReady={settings.tinkoffReady}
          onConfirmPaid={() => void publish(true)}
        />
      )}
    </div>
  )
}

export default function NewOrderPage() {
  return (
    <Suspense fallback={<p>Загружаем форму…</p>}>
      <NewOrderForm />
    </Suspense>
  )
}
