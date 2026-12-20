import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useOptionalLocale } from '../i18n/I18nContext'
import { LanguageSwitcher } from '../i18n/LanguageSwitcher'

export default function ReservationDialog({
  children,
  label,
  className,
  visible = true,
  busy = false,
  onClose,
}: {
  children: ReactNode
  label: string
  className: string
  visible?: boolean
  busy?: boolean
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const localeCtx = useOptionalLocale()
  const closeLabel = localeCtx?.locale === 'en' ? 'Close' : 'Đóng'

  useEffect(() => {
    const element = dialog.current
    if (!element || !visible) return
    if (!element.open) element.showModal()
    return () => {
      if (element.open) element.close()
    }
  }, [visible])

  return (
    <dialog
      ref={dialog}
      className={`reservation-dialog ${className}`}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onMouseDown={(event) => {
        if (event.target === dialog.current && !busy) onClose()
      }}
    >
      <div className="modal-top-controls">
        {localeCtx && <LanguageSwitcher compact />}
        <button type="button" className="modal-close" onClick={onClose} disabled={busy} aria-label={closeLabel}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  )
}
