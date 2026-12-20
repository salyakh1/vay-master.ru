'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import type { User, Story } from '@/lib/supabase'
import { Plus, Video } from '@/components/icons'
import { getInitials } from '@/lib/master-display'
import { canAddStory, groupMasterStories } from '@/lib/search-stories'
import './search-stories.css'

const StoryViewer = dynamic(() => import('@/components/StoryViewer'), { ssr: false })
const CreateStory = dynamic(() => import('@/components/CreateStory'), { ssr: false })

function StoryPhoto({ user, story }: { user: User; story?: Story }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [story?.media_type === 'photos' && story.media[0], user.avatar_url]
    .find((url): url is string => !!url && !failed.includes(url))
  return (
    <span className="vm-story-photo">
      {src ? (
        <Image src={src} width={54} height={54} alt="" unoptimized={!src.includes('supabase')}
          onError={() => setFailed((prev) => [...prev, src])} />
      ) : getInitials(user.full_name)}
      {story?.media_type === 'video' && <span className="vm-story-play"><Video size={13} aria-hidden /></span>}
    </span>
  )
}

export default function SearchStories({ user }: { user?: User | null }) {
  const [rows, setRows] = useState<Story[]>([])
  const [version, setVersion] = useState(0)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState<'create' | number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const add = !!user && canAddStory(user.role)
  const groups = useMemo(() => groupMasterStories(rows), [rows])

  useEffect(() => {
    const ctrl = new AbortController()
    const params = new URLSearchParams({ page: 'search' })
    if (user?.id) params.set('currentUserId', user.id)
    setError(false)
    fetch(`/api/stories?${params}`, { signal: ctrl.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('stories')
        const data = await response.json()
        if (!Array.isArray(data?.stories)) throw new Error('stories')
        if (!ctrl.signal.aborted) setRows(data.stories)
      })
      .catch(() => { if (!ctrl.signal.aborted) setError(true) })
    return () => ctrl.abort()
  }, [user?.id, version])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const el = dialog.current
    if (!el || modal === null) return
    el.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = previous
    }
  }, [modal])

  if (!groups.length && !add && !error && !notice) return null
  const single = groups.length === 0 && add
  const close = () => setModal(null)
  const created = () => {
    close()
    setNotice(user?.role === 'seller' ? 'История опубликована в разделе «Продавцы»' : 'История опубликована')
    setVersion((n) => n + 1)
  }

  return (
    <section className="vm-stories" aria-label="Истории мастеров">
      {(add || groups.length > 0) && (
        <div className={single ? 'vm-story-solo' : 'vm-story-strip scrollbar-hide'}>
          {add && user && (
            <button type="button" className="vm-story-add" aria-label="Добавить историю" onClick={() => setModal('create')}>
              <span className="vm-story-ring">
                <StoryPhoto user={user} />
                <span className="vm-story-plus"><Plus size={15} strokeWidth={2.5} aria-hidden /></span>
              </span>
              {single ? (
                <>
                  <span className="vm-story-prompt">
                    <strong>Ваша история</strong>
                    <span>{user.role === 'seller' ? 'Для раздела «Продавцы»' : 'Фото или видео работы'}</span>
                  </span>
                  <span className="vm-story-action">Добавить</span>
                </>
              ) : <span className="vm-story-label">Добавить</span>}
            </button>
          )}
          {groups.map(({ user: author, stories }, index) => {
            const own = author.id === user?.id
            const unseen = stories.some((story) => !story.viewed_by_user)
            const name = author.full_name?.trim() || 'Мастер'
            return (
              <button type="button" key={author.id} onClick={() => setModal(index)}
                aria-label={own ? 'Смотреть свою историю' : `Истории мастера ${name}${unseen ? ', есть новые' : ''}`}>
                <span className={unseen ? 'vm-story-ring vm-story-new' : 'vm-story-ring'}>
                  <StoryPhoto user={author} story={stories[0]} />
                </span>
                <span className="vm-story-label">{own ? 'Моя история' : name.split(/\s+/)[0]}</span>
              </button>
            )
          })}
        </div>
      )}
      {notice && <p className="vm-story-info" role="status">{notice}</p>}
      {error && (
        <p className="vm-story-info" role="status">
          Не удалось загрузить истории
          <button type="button" onClick={() => setVersion((n) => n + 1)}>Повторить</button>
        </p>
      )}
      {modal !== null && (
        <dialog ref={dialog} className="vm-story-dialog" onCancel={(event) => {
            event.preventDefault()
            if (!dialog.current?.querySelector('[aria-busy="true"]')) close()
          }}
          aria-label={modal === 'create' ? 'Новая история' : 'Просмотр историй'}>
          {modal === 'create' && add && user && (
            <CreateStory userId={user.id} onClose={close} onSuccess={created} searchRole={user.role} />
          )}
          {typeof modal === 'number' && (
            <StoryViewer stories={groups} initialIndex={modal} currentUserId={user?.id}
              onClose={() => { close(); if (user?.id) setVersion((n) => n + 1) }} />
          )}
        </dialog>
      )}
    </section>
  )
}
