import type { StaffVenueOption } from '@dinevina/shared'

export type PartnerF7Tab = 'dashboard' | 'availability'

export default function PartnerF7Toolbar({
  venueId,
  venueIds,
  venues,
  tab,
  onVenueChange,
  onTabChange,
  onBackToQueue,
}: {
  venueId: string
  venueIds: string[]
  venues: StaffVenueOption[]
  tab: PartnerF7Tab
  onVenueChange: (venueId: string) => void
  onTabChange: (tab: PartnerF7Tab) => void
  onBackToQueue?: () => void
}) {
  const venueLabelMap = new Map(venues.map((v) => [v.id, v.name]))

  return (
    <div className="f7-toolbar">
      <div className="f7-toolbar-left">
        {onBackToQueue && (
          <button type="button" className="outline-button f7-back-button" onClick={onBackToQueue}>
            ← Quay lại xử lý đặt bàn
          </button>
        )}
        <label>
          Nhà hàng đang quản lý
          <select
            value={venueId}
            onChange={(event) => onVenueChange(event.target.value)}
          >
            {venueIds.map((id) => (
              <option key={id} value={id}>
                {venueLabelMap.get(id) ?? id}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="detail-tab-row" role="tablist" aria-label="Chế độ xem vận hành">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dashboard'}
          className={tab === 'dashboard' ? 'active' : ''}
          onClick={() => onTabChange('dashboard')}
        >
          Tổng quan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'availability'}
          className={tab === 'availability' ? 'active' : ''}
          onClick={() => onTabChange('availability')}
        >
          Giờ & sức chứa
        </button>
      </div>
    </div>
  )
}
