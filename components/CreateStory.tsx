'use client'

import { useEffect, useState, useRef } from 'react'
import dynamic from 'next/dynamic'
import { supabase } from '@/lib/supabase'
import {
  Image as ImageIcon,
  Plus,
  Upload,
  Video,
  X,
} from '@/components/icons'
import { getMasterAccess } from '@/lib/masterAccess'
import { getProFeatureFlags, restrictionsDisabledForRole } from '@/lib/proSettings'

// Dynamic import для модального окна - загружается только при открытии
const ProUpgradeModal = dynamic(() => import('@/components/ProUpgradeModal'), {
  ssr: false,
})

interface CreateStoryProps {
  userId: string
  onClose: () => void
  onSuccess: () => void
  searchRole?: string
}

export default function CreateStory({ userId, onClose, onSuccess, searchRole }: CreateStoryProps) {
  const [mediaType, setMediaType] = useState<'photos' | 'video' | null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [video, setVideo] = useState<File | null>(null)
  const [description, setDescription] = useState('')
  const [uploading, setUploading] = useState(false)
  const [previews, setPreviews] = useState<string[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const [showProModal, setShowProModal] = useState(false)

  const urls = useRef(new Set<string>())
  const pending = useRef(false)
  const [hint, setHint] = useState('')
  useEffect(() => {
    const active = urls.current
    return () => {
      active.forEach((url) => URL.revokeObjectURL(url))
      active.clear()
    }
  }, [])

  const preview = (file: File) => {
    const url = URL.createObjectURL(file)
    urls.current.add(url)
    return url
  }
  const release = (url: string) => {
    URL.revokeObjectURL(url)
    urls.current.delete(url)
  }

  const ensureStoriesAllowed = async () => {
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    const role = (profile as any)?.role
    if (role !== 'master' && role !== 'seller') return true

    // Если админ отключил ограничения — разрешаем всем
    const flags = await getProFeatureFlags()
    if (restrictionsDisabledForRole(role, flags)) return true

    const access = getMasterAccess(profile)
    if (access.isPro || access.isTrial) return true

    setShowProModal(true)
    return false
  }

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    e.target.value = ''
    const next = files.slice(0, 4 - photos.length)
    if (!next.length || pending.current) return
    setHint(next.length < files.length ? 'Можно добавить до четырёх фотографий.' : '')
    setPhotos((prev) => [...prev, ...next])
    setMediaType('photos')
    const extra = next.map(preview)
    setPreviews((prev) => [...prev, ...extra])
  }

  const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || pending.current) return
    e.target.value = ''
    setHint('')

    // Проверяем длительность видео (максимум 30 секунд)
    const videoElement = document.createElement('video')
    videoElement.preload = 'metadata'
    videoElement.onloadedmetadata = () => {
      if (!urls.current.has(videoElement.src)) return
      release(videoElement.src)
      const duration = videoElement.duration
      if (!Number.isFinite(duration) || duration > 30) {
        alert('Видео должно быть не более 30 секунд')
        return
      }
      setVideo(file)
      setMediaType('video')
      setPreviews([preview(file)])
    }
    videoElement.onerror = () => {
      release(videoElement.src)
      setHint('Не удалось открыть видео. Выберите другой файл.')
    }
    videoElement.src = preview(file)
  }

  const handleUpload = async () => {
    if (pending.current || !mediaType) return
    if (mediaType === 'photos' && photos.length === 0) return
    if (mediaType === 'video' && !video) return

    pending.current = true
    setUploading(true)

    try {
      if (!(await ensureStoriesAllowed())) return
      const mediaUrls: string[] = []

      if (mediaType === 'photos') {
        // Загружаем фото
        for (const photo of photos) {
          const fileExt = photo.name.split('.').pop()
          const fileName = `${userId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`

          const { error: uploadError } = await supabase.storage
            .from('stories')
            .upload(fileName, photo)

          if (uploadError) throw uploadError

          const { data: { publicUrl } } = supabase.storage
            .from('stories')
            .getPublicUrl(fileName)

          mediaUrls.push(publicUrl)
        }
      } else if (mediaType === 'video' && video) {
        // Загружаем видео
        const fileExt = video.name.split('.').pop()
        const fileName = `${userId}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`

        const { error: uploadError } = await supabase.storage
          .from('stories')
          .upload(fileName, video)

        if (uploadError) throw uploadError

        const { data: { publicUrl } } = supabase.storage
          .from('stories')
          .getPublicUrl(fileName)

        mediaUrls.push(publicUrl)
      }

      // Создаем историю через API
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('Не авторизован')
      const response = await fetch('/api/stories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          media: mediaUrls,
          mediaType,
          description: description.trim() || null,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Ошибка при создании истории')
      }

      // Очищаем превью
      previews.forEach(release)
      setPreviews([])
      setPhotos([])
      setVideo(null)
      setMediaType(null)

      onSuccess()
    } catch (error: any) {
      console.error('Error creating story:', error)
      alert(`Ошибка: ${error.message || 'Не удалось создать историю'}`)
    } finally {
      pending.current = false
      setUploading(false)
    }
  }

  const handleRemovePhoto = (index: number) => {
    const newPhotos = photos.filter((_, i) => i !== index)
    setPhotos(newPhotos)
    const newPreviews = previews.filter((_, i) => i !== index)
    release(previews[index])
    setHint('')
    if (!newPhotos.length) setMediaType(null)
    setPreviews(newPreviews)
  }

  return (
    <div aria-busy={uploading} className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain">
        <div className="sticky top-0 z-10 bg-white border-b border-border-light px-4 py-2.5 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-graphite-secondary">Создать историю</h2>
          <button
            onClick={onClose}
            aria-label="Закрыть создание истории"
            disabled={uploading}
            className="grid place-items-center rounded-full h-11 w-11 -mr-2 text-text-secondary hover:text-text-primary transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {searchRole && (
            <p className="text-sm text-slate-600">
              {searchRole === 'seller' ? 'История появится в разделе «Продавцы».' : 'История появится в разделе «Мастера».'}
            </p>
          )}
          {hint && <p role="status" className="text-sm text-slate-600">{hint}</p>}
          {!mediaType ? (
            // Выбор типа медиа
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 min-w-0 px-1 py-5 sm:p-6 bg-[#f8f8fa] border border-border-light rounded-2xl hover:border-brand-accent transition-colors"
              >
                <ImageIcon size={27} className="text-brand-accent mb-1" aria-hidden />
                <strong className="text-graphite-secondary text-sm">Фото</strong>
                <span className="text-xs text-slate-600">До 4 снимков</span>
              </button>
              <button
                onClick={() => videoInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 min-w-0 px-1 py-5 sm:p-6 bg-[#f8f8fa] border border-border-light rounded-2xl hover:border-brand-accent transition-colors"
              >
                <Video size={27} className="text-brand-accent mb-1" aria-hidden />
                <strong className="text-graphite-secondary text-sm">Видео</strong>
                <span className="text-xs text-slate-600">До 30 секунд</span>
              </button>
            </div>
          ) : (
            // Превью и загрузка
            <div className="space-y-4">
              {mediaType === 'photos' && (
                <div className="grid grid-cols-2 gap-3">
                  {previews.map((preview, index) => (
                    <div key={preview} className="relative group">
                      <img
                        src={preview}
                        alt={`Фото ${index + 1}`}
                        className="w-full aspect-square object-cover rounded-xl"
                      />
                      <button
                        aria-label={`Удалить фото ${index + 1}`}
                        disabled={uploading}
                        onClick={() => handleRemovePhoto(index)}
                        className="absolute top-2 right-2 bg-black/65 text-white rounded-full p-2.5 hover:bg-black/80"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  {photos.length < 4 && (
                    <button
                      disabled={uploading}
                      aria-label="Добавить ещё фото"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center justify-center aspect-square border-2 border-dashed border-border-light rounded-lg hover:border-brand-accent transition-colors"
                    >
                      <Plus size={32} className="text-text-secondary" />
                    </button>
                  )}
                </div>
              )}

              {mediaType === 'video' && previews[0] && (
                <div className="relative">
                  <video
                    src={previews[0]}
                    controls
                    className="w-full rounded-lg"
                  />
                </div>
              )}

              {/* Поле для описания */}
              <div className="space-y-2">
                <label htmlFor="create-story-description" className="text-sm font-medium text-graphite-secondary">
                  Описание (необязательно)
                </label>
                <textarea
                  id="create-story-description"
                  disabled={uploading}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Добавьте описание к истории..."
                  className="w-full input min-h-[80px] resize-none"
                  maxLength={200}
                />
                <div className="text-xs text-text-secondary text-right">
                  {description.length}/200
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handleUpload}
                  disabled={uploading || (mediaType === 'photos' && photos.length === 0) || (mediaType === 'video' && !video)}
                  className="flex-1 rounded-xl min-h-11 py-2.5 px-3 font-semibold text-sm bg-brand-accent text-white hover:bg-brand-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {uploading ? 'Загрузка...' : 'Опубликовать'}
                </button>
                <button
                  disabled={uploading}
                  onClick={() => {
                    setHint('')
                    setMediaType(null)
                    setPhotos([])
                    setVideo(null)
                    setDescription('')
                    previews.forEach(release)
                    setPreviews([])
                  }}
                  className="rounded-xl min-h-11 py-2.5 px-3 font-semibold text-sm border border-border-light hover:bg-bg-secondary"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Скрытые input'ы */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handlePhotoSelect}
        className="hidden"
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        onChange={handleVideoSelect}
        className="hidden"
      />

      <ProUpgradeModal
        isOpen={showProModal}
        onClose={() => setShowProModal(false)}
        title="Истории доступны только в PRO"
        description="После пробной недели добавление историй доступно только в статусе PRO мастер/продавец."
        ctaText="Купить PRO"
      />
    </div>
  )
}
