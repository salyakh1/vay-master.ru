'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Search, X } from 'lucide-react'
import FilterIcon from '@/components/catalog/FilterIcon'
import { supabase } from '@/lib/supabase'
import {
  buildOrderTree,
  filterOrderTree,
  orderSelection,
  type Category,
  type Selection,
} from '@/lib/order-catalog'

export function useOrderTree() {
  const [tree, setTree] = useState<Category[]>([])
  const [failed, setFailed] = useState(false)
  const [tryNo, retry] = useState(0)
  useEffect(() => {
    let stale = false
    setFailed(false)
    Promise.all([
      supabase.from('categories').select('id,name').order('sort_order').order('name'),
      supabase.from('subcategories').select('id,name,category_id').order('sort_order').order('name'),
    ])
      .then(([roots, children]) => {
        if (stale) return
        if (roots.error || children.error || !roots.data.length || !children.data.length) setFailed(true)
        else setTree(buildOrderTree(roots.data, children.data))
      })
      .catch(() => {
        if (!stale) setFailed(true)
      })
    return () => {
      stale = true
    }
  }, [tryNo])
  return { tree, failed, reload: () => retry((n) => n + 1) }
}

export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="vo-sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="vo-sheet-body">
        <div className="vo-row">
          <h2>{title}</h2>
          <button type="button" aria-label="Закрыть" className="vo-square" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

type Props = {
  catalog: ReturnType<typeof useOrderTree>
  value: Selection
  onChange: (value: Selection) => void
  allowParent?: boolean
}

export default function OrderPicker({ catalog, value, onChange, allowParent = false }: Props) {
  const { tree, failed, reload } = catalog
  const [open, show] = useState(false)
  const [parentId, go] = useState('')
  const [query, search] = useState('')
  const { category, subcategory } = orderSelection(tree, value)
  const parent = tree.find((row) => row.id === parentId)
  const result = filterOrderTree(parent ? [parent] : tree, query)
  const select = (categoryId: string, subcategoryId = '') => {
    onChange({ categoryId, subcategoryId })
    show(false)
  }
  const path = [category?.name || '', subcategory?.name || ''].filter(Boolean)
  const label = category
    ? subcategory?.name || (allowParent ? 'Все подкатегории' : 'Выберите подкатегорию')
    : allowParent
      ? 'Все категории'
      : 'Выберите категорию'
  if (failed)
    return (
      <button type="button" className="vo-error" onClick={reload}>
        Не удалось загрузить категории. Повторить
      </button>
    )
  return (
    <>
      <button
        type="button"
        className="vo-pick"
        disabled={!tree.length}
        onClick={() => {
          go(category?.id || '')
          search('')
          show(true)
        }}
      >
        <span className="vo-icon">
          <FilterIcon path={path} size={23} />
        </span>
        <span>
          {category && <small>{category.name}</small>}
          {tree.length ? label : 'Загружаем категории…'}
        </span>
        <ChevronRight size={18} />
      </button>
      {open && (
        <Sheet title={parent ? 'Подкатегория' : 'Категория'} close={() => show(false)}>
          {parent && (
            <button
              type="button"
              className="vo-back"
              onClick={() => {
                go('')
                search('')
              }}
            >
              <ArrowLeft size={18} />
              {parent.name}
            </button>
          )}
          <label className="vo-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Поиск по каталогу"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
              placeholder={parent ? 'Найти подкатегорию' : 'Например, ламинат'}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="vo-options" key={parentId}>
            {allowParent && !query.trim() && (
              <button type="button" onClick={() => select(parentId)}>
                {parent ? 'Все в этой категории' : 'Все категории'}
              </button>
            )}
            {!parent && !query.trim()
              ? tree.map((row) => (
                  <button type="button" key={row.id} onClick={() => go(row.id)}>
                    <FilterIcon path={[row.name]} size={23} />
                    <span>{row.name}</span>
                    <ChevronRight size={17} />
                  </button>
                ))
              : result.map((row) =>
                  row.children.map((sub) => (
                    <button type="button" key={sub.id} onClick={() => select(row.id, sub.id)}>
                      <FilterIcon path={[row.name, sub.name]} size={22} />
                      <span>
                        {!parent && <small>{row.name}</small>}
                        {sub.name}
                      </span>
                      {sub.id === value.subcategoryId && <Check size={18} />}
                    </button>
                  )),
                )}
            {!result.some((row) => row.children.length) && (
              <p className="vo-hint">
                {query.trim()
                  ? 'Ничего не найдено. Попробуйте другое слово.'
                  : 'В этой категории пока нет подкатегорий.'}
              </p>
            )}
          </div>
        </Sheet>
      )}
    </>
  )
}
