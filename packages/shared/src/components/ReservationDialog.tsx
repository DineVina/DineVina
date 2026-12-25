import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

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

  // Layout effect: đóng <dialog> trước khi React gỡ khỏi trang để trình duyệt trả focus về nút đã mở.
  useLayoutEffect(() => {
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
        if (event.target !== dialog.current || busy) return
        const bounds = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom
        ) onClose()
      }}
    >
      <button type="button" className="modal-close" onClick={onClose} disabled={busy} aria-label="Đóng">
        ×
      </button>
      {children}
    </dialog>
  )
}
