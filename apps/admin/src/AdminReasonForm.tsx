import { useId } from 'react'

/** Ô nhập lý do bắt buộc dùng chung cho trả sửa / từ chối / tạm ngưng. */
export default function AdminReasonForm({
  label,
  placeholder,
  confirmLabel,
  value,
  saving,
  onChange,
  onConfirm,
  onCancel,
}: {
  label: string
  placeholder: string
  confirmLabel: string
  value: string
  saving: boolean
  onChange: (value: string) => void
  onConfirm: () => void
  onCancel: () => void
}) {
  const id = useId()
  return (
    <div className="av2-reason">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      <div className="av2-reason-actions">
        <button type="button" className="av2-btn av2-btn-ghost" disabled={saving} onClick={onCancel}>
          Hủy
        </button>
        <button type="button" className="av2-btn av2-btn-dark" disabled={saving} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}
