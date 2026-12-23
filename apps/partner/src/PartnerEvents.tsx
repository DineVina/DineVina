import { useCallback, useEffect, useState } from 'react'
import {
  SLOT_GRANULARITY_MINUTES,
  eventStatusLabel,
  eventStatusTone,
  formatBookingDate,
  listPartnerEvents,
  requestErrorMessage,
} from '@dinevina/shared'
import type { EventInquiry, PartnerActor, StaffVenueOption } from '@dinevina/shared'
import PartnerEventDetail from './PartnerEventDetail'

const OPEN_GROUP = new Set([
  'New', 'Submitted', 'In discussion', 'Under review',
  'Clarification requested', 'Proposal sent', 'Revision requested', 'Proposal accepted',
])

export default function PartnerEvents({
  actor,
  venues,
  onNotify,
}: {
  actor: PartnerActor
  venues: StaffVenueOption[]
  onNotify: (title: string, msg: string) => void
}) {
  const [items, setItems] = useState<EventInquiry[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [venueFilter, setVenueFilter] = useState('')
  const [bucket, setBucket] = useState<'open' | 'confirmed' | 'closed' | 'all'>('open')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const allowedVenues = venues.filter((v) => actor.venueIds.includes(v.id))

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listPartnerEvents({ venue_id: venueFilter || undefined })
      setItems(data)
      setSelectedId((prev) => (data.some((d) => d.id === prev) ? prev : data[0]?.id ?? ''))
    } catch (err) {
      setError(requestErrorMessage(err, 'Không tải được hàng đợi yêu cầu tiệc.'))
    } finally {
      setLoading(false)
    }
  }, [venueFilter])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = items.filter((item) => {
    if (bucket === 'open') return OPEN_GROUP.has(item.status)
    if (bucket === 'confirmed') return item.status === 'Event confirmed'
    if (bucket === 'closed') return item.status === 'Closed' || item.status === 'Cancelled'
    return true
  })

  const selected = filtered.find((i) => i.id === selectedId) ?? filtered[0] ?? null

  return (
    <div className="f7-body">
      <div className="detail-section-heading">
        <div>
          <h2>Yêu cầu đặt tiệc</h2>
          <p>Xử lý yêu cầu, gửi báo giá nhiều phiên bản theo khung {SLOT_GRANULARITY_MINUTES} phút và xác nhận giữ chỗ.</p>
        </div>
        <button type="button" className="outline-button" onClick={() => void load()} disabled={loading}>
          Làm mới
        </button>
      </div>

      <div className="f7-filter-row">
        <select aria-label="Lọc nhà hàng" value={venueFilter} onChange={(e) => setVenueFilter(e.target.value)}>
          <option value="">Tất cả nhà hàng được phân quyền</option>
          {allowedVenues.map((v) => (
            <option key={v.id} value={v.id}>{v.name}</option>
          ))}
        </select>
        <div className="event-action-bar" role="tablist" aria-label="Nhóm yêu cầu tiệc">
          {([
            ['open', 'Đang mở'],
            ['confirmed', 'Đã xác nhận'],
            ['closed', 'Đã đóng / hủy'],
            ['all', 'Tất cả'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={bucket === key}
              className={bucket === key ? 'primary-button small' : 'outline-button'}
              onClick={() => setBucket(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="event-error-banner" role="alert">
          <span>{error}</span>
          {!items.length && <button type="button" className="outline-button" onClick={() => void load()}>Thử lại</button>}
        </div>
      )}
      {loading ? (
        <p className="staff-empty" role="status">Đang tải danh sách yêu cầu tiệc...</p>
      ) : error && !items.length ? null : filtered.length === 0 ? (
        <div className="empty-inline">Không có yêu cầu đặt tiệc trong nhóm này.</div>
      ) : (
        <div className="event-panel-grid">
          <div className="event-queue-list">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`event-queue-item ${selected?.id === item.id ? 'active' : ''}`}
                onClick={() => setSelectedId(item.id)}
              >
                <div className="record-title">
                  <strong>{item.occasion}</strong>
                  <span className={`staff-badge ${eventStatusTone(item.status)}`}>
                    {eventStatusLabel(item.status)}
                  </span>
                </div>
                <small>{item.inquiry_code} · {item.customer_name} · {item.party_size} khách</small>
                <small>{item.venue_name} · {formatBookingDate(item.preferred_date)}</small>
                {item.cancellation_pending && <small><b>Đang chờ duyệt hủy tiệc</b></small>}
              </button>
            ))}
          </div>
          {selected && (
            <PartnerEventDetail
              inquiry={selected}
              onReload={load}
              onUpdated={(updated, notice) => {
                setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
                if (updated.status === 'Event confirmed') setBucket('confirmed')
                else if (updated.status === 'Closed' || updated.status === 'Cancelled') setBucket('closed')
                setSelectedId(updated.id)
                onNotify('Yêu cầu tiệc', notice)
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
