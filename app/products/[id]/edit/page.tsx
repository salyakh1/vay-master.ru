'use client'

import ProductFilterIcon from '@/components/catalog/ProductFilterIcon'
import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { supabase, Product, ProductCategory, ProductSubcategory, PRODUCT_CATEGORY_SECTIONS } from '@/lib/supabase'
import Navbar from '@/components/Navbar'

export default function EditProductPage() {
  const params = useParams()
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const [product, setProduct] = useState<Product | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [subcategoryId, setSubcategoryId] = useState('')
  const [productCategories, setProductCategories] = useState<ProductCategory[]>([])
  const [productSubcategories, setProductSubcategories] = useState<ProductSubcategory[]>([])
  const [inStock, setInStock] = useState(true)
  const [stockCount, setStockCount] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/')
    }
  }, [user, authLoading, router])

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const { data: categoriesData, error: categoriesError } = await supabase
          .from('product_categories')
          .select('*')
          .order('name', { ascending: true })
        if (categoriesError) throw categoriesError

        const { data: subcategoriesData, error: subcategoriesError } = await supabase
          .from('product_subcategories')
          .select('*')
          .order('name', { ascending: true })
        if (subcategoriesError) throw subcategoriesError

        setProductCategories((categoriesData as ProductCategory[]) || [])
        setProductSubcategories((subcategoriesData as ProductSubcategory[]) || [])
      } catch (error) {
        console.error('Error fetching product categories:', error)
        setProductCategories([])
        setProductSubcategories([])
      }
    }
    fetchCategories()
  }, [])

  useEffect(() => {
    if (params.id && user) {
      fetchProduct()
    }
  }, [params.id, user])

  const fetchProduct = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', params.id)
        .single()

      if (error) throw error

      if (data.seller_id !== user?.id) {
        router.push('/products')
        return
      }

      setProduct(data as Product)
      setName(data.name)
      setDescription(data.description)
      setPrice(data.price.toString())
      setCategoryId(data.category_id || '')
      setSubcategoryId(data.subcategory_id || '')
      setInStock(data.in_stock)
      setStockCount(data.stock_count?.toString() || '')
    } catch (error) {
      console.error('Error fetching product:', error)
      router.push('/products')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !product) return

    setSaving(true)
    try {
      const { error } = await supabase
        .from('products')
        .update({
          name: name.trim(),
          description: description.trim(),
          price: parseFloat(price),
          category: productCategories.find((c) => c.id === categoryId)?.name || product?.category || '',
          category_id: categoryId || null,
          subcategory_id: subcategoryId || null,
          in_stock: inStock,
          stock_count: stockCount ? parseInt(stockCount) : null,
        })
        .eq('id', product.id)

      if (error) throw error

      router.push(`/products/${product.id}`)
    } catch (error) {
      console.error('Error updating product:', error)
      alert('Ошибка при обновлении товара')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!user || !product) return
    if (!confirm('Вы уверены, что хотите удалить этот товар?')) return

    try {
      const { error } = await supabase
        .from('products')
        .delete()
        .eq('id', product.id)

      if (error) throw error

      router.push('/products')
    } catch (error) {
      console.error('Error deleting product:', error)
      alert('Ошибка при удалении товара')
    }
  }

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Загрузка...</div>
      </div>
    )
  }

  if (!user || !product) return null

  return (
    <div className="min-h-screen bg-white pb-20 overflow-x-hidden">
      <Navbar />
      <div className="mx-auto w-full max-w-2xl px-3 py-4 sm:px-4">
        <div className="card !p-4 sm:!p-6 overflow-x-hidden">
            <h1 className="text-2xl font-bold mb-6">Редактировать товар</h1>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Название товара *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="input"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Описание *
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  className="textarea"
                  rows={5}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Цена (₽) *
                  </label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                    min="0"
                    step="0.01"
                    className="input"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-2 text-sm font-medium mb-2">
                    {categoryId && (
                      <ProductFilterIcon
                        category={productCategories.find(c => c.id === categoryId)}
                        subcategory={productSubcategories.find(s => s.id === subcategoryId && s.category_id === categoryId)}
                        size={20}
                        className="text-brand-accent"
                      />
                    )}
                    Категория и каталог *
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <select
                      value={categoryId}
                      onChange={(e) => {
                        const val = e.target.value
                        setCategoryId(val)
                        setSubcategoryId('')
                      }}
                      required
                      className="input"
                    >
                      <option value="">Выберите категорию</option>
                      {PRODUCT_CATEGORY_SECTIONS.map((section) => {
                        const categories = productCategories.filter((cat) => cat.section === section.id)
                        if (categories.length === 0) return null
                        return (
                          <optgroup key={section.id} label={section.label}>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </optgroup>
                        )
                      })}
                    </select>
                    <select
                      value={subcategoryId}
                      onChange={(e) => setSubcategoryId(e.target.value)}
                      required
                      className="input"
                      disabled={!categoryId}
                    >
                      <option value="">
                        {categoryId ? 'Выберите каталог' : 'Сначала выберите категорию'}
                      </option>
                      {productSubcategories
                        .filter((sub) => !categoryId || sub.category_id === categoryId)
                        .map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={inStock}
                    onChange={(e) => setInStock(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>В наличии</span>
                </label>
              </div>

              {inStock && (
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Количество на складе
                  </label>
                  <input
                    type="number"
                    value={stockCount}
                    onChange={(e) => setStockCount(e.target.value)}
                    min="0"
                    className="input"
                    placeholder="Оставьте пустым, если неограниченно"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2 w-full min-w-0">
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary w-full min-w-0 !px-4"
                >
                  {saving ? 'Сохранение...' : 'Сохранить'}
                </button>
                <div className="grid grid-cols-2 gap-2 w-full min-w-0">
                  <button
                    type="button"
                    onClick={() => router.back()}
                    className="btn btn-outline w-full min-w-0 !px-3"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="btn btn-outline w-full min-w-0 !px-3 text-red-600 hover:bg-red-50"
                  >
                    Удалить
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
  )
}

