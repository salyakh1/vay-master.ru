'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import type { User, Story } from '@/lib/supabase'
import { Plus, Video } from '@/components/icons'
import { getInitials } from '@/lib/master-display'
import { groupStories, destination, type Board } from '@/lib/story-board'
import { storyRequest } from '@/lib/story-client'
import { canAddStory } from '@/lib/search-stories'
import './search-stories.css'

const StoryViewer = dynamic(() => import('@/components/StoryViewer'), { ssr: false })
const CreateStory = dynamic(() => import('@/components/CreateStory'), { ssr: false })

function StoryPhoto({ user, story }: { user: User; story?: Story }) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [story?.media_type === 'photos' && story.media[0], user.avatar_url].find(
    (url): url is string => !!url && !failed.includes(url),
  )
  return (
    <span className="vm-story-photo">
      {src ? (
        <Image
          src={src}
          width={54}
          height={54}
          alt=""
          unoptimized={!src.includes('supabase')}
          onError={() => setFailed((prev) => [...prev, src])}
        />
      ) : (
        getInitials(user.full_name)
      )}
      {story?.media_type === 'video' && (
        <span className="vm-story-play">
          <Video size={13} aria-hidden />
        </span>
      )}
    </span>
  )
}

type Props = { user?: User | null; page?: Board }
export default function SearchStories({ user, page = 'search' }: Props) {
  return <StoryRow user={user} page={page} key={page + ':' + (user?.id || 'guest') + user?.role} />
}
function StoryRow({ user, page = 'search' }: Props) {
  const [rows, setRows] = useState<Story[]>([])
  const [version, setVersion] = useState(0)
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState<'create' | number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const add = !!user && canAddStory(user.role)
  const [now, tick] = useState(() => Date.now())
  const groups = useMemo(() => groupStories(rows, page, user?.id, now), [rows, page, user?.id, now])
  const [snapshot, freeze] = useState(groups)
  const [busy, loading] = useState(true)
  const refresh = () => setVersion((n) => n + 1)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 15000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const title = page === 'products' ? 'Истории магазинов' : page === 'feed' ? 'Истории' : 'Истории мастеров'
  const target = destination(user?.role)
  const cross =
    (page === 'products' && user?.role === 'master') || (page === 'search' && user?.role === 'seller')

  useEffect(() => {
    const ctrl = new AbortController()
    setError(false)
    storyRequest('/api/stories?page=' + page, user?.id, { signal: ctrl.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('stories')
        const data = await response.json()
        if (!Array.isArray(data?.stories)) throw new Error('stories')
        if (!ctrl.signal.aborted) {
          setRows(data.stories)
          tick(Date.now())
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true)
      })
      .finally(() => {
        if (!ctrl.signal.aborted) loading(false)
      })
    return () => ctrl.abort()
  }, [user?.id, version, page])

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

  if (!groups.length && !add && !error && !notice && page !== 'products' && modal === null) return null
  const single = groups.length === 0 && add
  const close = () => setModal(null)
  const created = (story: Story) => {
    close()
    if (story?.id) {
      setRows((old) => [story, ...old])
      tick(Date.now())
    }
    setNotice('История опубликована в разделе «' + target + '»')
    refresh()
  }

  return (
    <section className="vm-stories" aria-label={title}>
      {page !== 'search' && (
        <div className="vm-board-title">
          <strong>{title}</strong>
          <span>{'24 часа'}</span>
        </div>
      )}
      {!add && !groups.length && !error && page === 'products' && (
        <p className="vm-story-info" role="status">
          {busy ? 'Загружаем истории…' : 'У магазинов пока нет новых историй'}
        </p>
      )}
      {(add || groups.length > 0) && (
        <div className={single ? 'vm-story-solo' : 'vm-story-strip scrollbar-hide'}>
          {add && user && (
            <button
              type="button"
              className="vm-story-add"
              aria-label={'Добавить историю в раздел «' + target + '»'}
              onClick={() => setModal('create')}
            >
              <span className="vm-story-ring">
                <StoryPhoto user={user} />
                <span className="vm-story-plus">
                  <Plus size={15} strokeWidth={2.5} aria-hidden />
                </span>
              </span>
              {single ? (
                <>
                  <span className="vm-story-prompt">
                    <strong>Ваша история</strong>
                    <span>Для раздела «{target}»</span>
                  </span>
                  <span className="vm-story-action">Добавить</span>
                </>
              ) : (
                <span className="vm-story-label">{cross ? target : 'Добавить'}</span>
              )}
            </button>
          )}
          {groups.map(({ user: author, stories }, index) => {
            const own = author.id === user?.id
            const unseen = stories.some((story) => !story.viewed_by_user)
            const name = author.full_name?.trim() || (author.role === 'seller' ? 'Магазин' : 'Мастер')
            return (
              <button
                type="button"
                key={author.id}
                onClick={() => {
                  freeze(groups)
                  setModal(index)
                }}
                aria-label={own ? 'Смотреть свою историю' : `Истории ${name}${unseen ? ', есть новые' : ''}`}
              >
                <span className={unseen ? 'vm-story-ring vm-story-new' : 'vm-story-ring'}>
                  <StoryPhoto user={author} story={stories[0]} />
                </span>
                <span className="vm-story-label">{own ? 'Моя история' : name}</span>
              </button>
            )
          })}
        </div>
      )}
      {notice && (
        <p className="vm-story-info" role="status">
          {notice}
          {cross && <a href={user?.role === 'master' ? '/search' : '/products'}> Перейти</a>}
        </p>
      )}
      {error && (
        <p className="vm-story-info" role="status">
          Не удалось загрузить истории
          <button type="button" onClick={() => setVersion((n) => n + 1)}>
            Повторить
          </button>
        </p>
      )}
      {modal !== null && (
        <dialog
          ref={dialog}
          className="vm-story-dialog"
          onCancel={(event) => {
            event.preventDefault()
            if (!dialog.current?.querySelector('[aria-busy="true"]')) close()
          }}
          aria-label={modal === 'create' ? 'Новая история' : 'Просмотр историй'}
        >
          {modal === 'create' && add && user && (
            <CreateStory userId={user.id} onClose={close} onSuccess={created} searchRole={user.role} />
          )}
          {typeof modal === 'number' && (
            <StoryViewer
              stories={snapshot}
              initialIndex={modal}
              currentUserId={user?.id}
              onClose={() => {
                close()
                if (user?.id) setVersion((n) => n + 1)
              }}
            />
          )}
        </dialog>
      )}
    </section>
  )
}
