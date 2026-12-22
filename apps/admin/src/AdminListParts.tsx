import { AdminIcon } from './AdminSidebar'

export type StatusTab = { value: string; label: string; count?: number }

/** Hàng tab lọc theo trạng thái (Figma A1-list / A2-list / A3-list). */
export function AdminStatusTabs({
  tabs,
  value,
  label,
  onChange,
}: {
  tabs: StatusTab[]
  value: string
  label: string
  onChange: (value: string) => void
}) {
  return (
    <div className="av2-tabs" role="group" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          className={`av2-chip${value === tab.value ? ' active' : ''}`}
          aria-pressed={value === tab.value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {typeof tab.count === 'number' ? <span>{tab.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

/** Thanh "← Quay lại danh sách" + vị trí bản ghi + nút trước/sau (màn chi tiết). */
export function AdminBackBar({
  crumb,
  title,
  position,
  onBack,
  onPrev,
  onNext,
}: {
  crumb: string
  title: string
  position: string
  onBack: () => void
  onPrev?: () => void
  onNext?: () => void
}) {
  return (
    <div className="av2-backbar">
      <button type="button" className="av2-btn av2-btn-ghost av2-back" onClick={onBack}>
        <AdminIcon name="chevron" />
        Quay lại danh sách
      </button>
      <p className="av2-crumb">
        {crumb} <span aria-hidden="true">›</span> <b>{title}</b>
      </p>
      <span className="av2-position">{position}</span>
      <button type="button" className="av2-icon-btn" aria-label="Bản ghi trước" disabled={!onPrev} onClick={onPrev}>
        <AdminIcon name="chevron" />
      </button>
      <button type="button" className="av2-icon-btn av2-flip" aria-label="Bản ghi sau" disabled={!onNext} onClick={onNext}>
        <AdminIcon name="chevron" />
      </button>
    </div>
  )
}

/** Mũi tên cuối dòng bảng (trang trí). */
export function RowChevron() {
  return (
    <span className="av2-row-go" aria-hidden="true">
      <AdminIcon name="chevron" />
    </span>
  )
}
