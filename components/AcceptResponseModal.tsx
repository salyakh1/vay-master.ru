'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle, X } from '@/components/icons'
interface AcceptResponseModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
  masterName: string
  price?: number
}

export default function AcceptResponseModal({
  isOpen,
  onClose,
  onConfirm,
  masterName,
  price
}: AcceptResponseModalProps) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleConfirm = async () => {
    setError('')
    setConfirming(true)
    try {
      await onConfirm()
      onClose()
    } catch (err: any) {
      setError(err.message || 'Ошибка при принятии отклика')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border-color">
          <h2 className="text-xl font-semibold text-text-primary">
            Подтвердите выбор исполнителя
          </h2>
          <button
            aria-label="Закрыть"
            onClick={onClose}
            disabled={confirming}
            className="p-2 hover:bg-bg-secondary rounded-md transition-colors disabled:opacity-50"
          >
            <X size={20} className="text-text-secondary" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div className="flex items-start gap-3 p-4 bg-yellow-50 border border-yellow-200 rounded-md">
            <AlertCircle size={20} className="text-yellow-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-yellow-800">
              <p className="font-medium mb-2">Вы выбираете исполнителя</p>
              <ul className="list-disc list-inside space-y-1 text-yellow-700">
                <li>Другие пользователи не смогут откликаться</li>
                <li>Заказ перейдёт в работу</li>
                <li>Все остальные отклики будут отклонены</li>
              </ul>
            </div>
          </div>

          <div className="p-4 bg-bg-secondary rounded-md border border-border-color">
            <div className="text-sm text-text-secondary mb-2">Исполнитель</div>
            <div className="text-lg font-semibold text-text-primary mb-2">
              {masterName}
            </div>
            {price && (
              <div className="text-base font-medium text-brand-accent">
                {price.toLocaleString('ru-RU')} ₽
              </div>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm flex items-start gap-2">
              <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={confirming}
              className="flex-1 min-w-[104px] btn btn-secondary"
            >
              Отменить
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming}
              className="flex-1 min-w-[158px] vo-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {confirming ? (
                <>
                  <span className="animate-spin">⏳</span>
                  <span>Принятие...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={18} />
                  <span>Принять отклик</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

