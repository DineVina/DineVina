import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

/** Các lớp phủ đang mở; chỉ lớp trên cùng xử lý phím. */
const openLayers: HTMLElement[] = []

function focusableIn(layer: HTMLElement) {
  return [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0)
}

/**
 * Giữ Tab trong lớp phủ không dùng <dialog>, đóng bằng Escape và trả focus về nút đã mở.
 * Popup dùng <dialog> đã có sẵn hành vi này qua ReservationDialog.
 */
export function useModalFocus(ref: RefObject<HTMLElement | null>, active: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const layer = ref.current
    if (!active || !layer) return
    const opener = document.activeElement
    openLayers.push(layer)
    if (!layer.contains(opener)) focusableIn(layer)[0]?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || openLayers[openLayers.length - 1] !== layer) return
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusableIn(layer)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const current = document.activeElement
      if (!layer.contains(current) || current === (event.shiftKey ? first : last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      openLayers.splice(openLayers.indexOf(layer), 1)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [active, ref])
}
