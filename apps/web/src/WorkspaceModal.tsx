import { Suspense, lazy, useState } from 'react'
import { ReservationDialog } from '@dinevina/shared'
import type { EventRequest } from '@dinevina/shared'

const CustomerReservations = lazy(() => import('./CustomerReservations'))

export default function WorkspaceModal({
  customerId,
  initialReservationId,
  events,
  onClose,
  onEventAccept,
}: {
  customerId: string
  initialReservationId: string | null
  events: EventRequest[]
  onClose: () => void
  onEventAccept: (id: number) => void
}) {
  const [tab, setTab] = useState<'bookings' | 'events'>('bookings')
  const tabs: Array<{ key: typeof tab; label: string }> = [
    { key: 'bookings', label: 'Đặt bàn' },
    { key: 'events', label: 'Sự kiện' },
  ]

  return (
    <ReservationDialog className="feature-modal workspace-modal" label="Trung tâm DineVina" onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">Trung tâm DineVina</p>
        <h2>Hành trình của tôi</h2>
      </div>
      <div className="modal-tabs" role="tablist" aria-label="Danh mục trung tâm">
        {tabs.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? 'active' : ''}
            key={item.key}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="feature-modal-body workspace-body">
        <Suspense fallback={<p className="staff-empty" role="status">Đang tải không gian làm việc…</p>}>
          {tab === 'bookings' && (
            <CustomerReservations customerId={customerId} initialId={initialReservationId} />
          )}
          {tab === 'events' && (
            <div>
              <div className="detail-section-heading">
                <div>
                  <h3>Yêu cầu tiệc & trao đổi</h3>
                  <p>Theo dõi đề xuất, điều kiện và lịch sử hội thoại</p>
                </div>
                <span>{events.length} yêu cầu</span>
              </div>
              <div className="event-request-list">
                {events.length === 0 ? (
                  <div className="empty-inline">Bạn chưa gửi yêu cầu sự kiện.</div>
                ) : (
                  events.map((item) => (
                    <article key={item.id}>
                      <div className="record-title">
                        <h4>{item.occasion} · {item.venueName}</h4>
                        <span className="status-chip confirmed">{item.status}</span>
                      </div>
                      <p>{item.date} · {item.guests} khách · {item.budget}</p>
                      <div className="event-thread">
                        {item.messages.map((entry) => <span key={entry}>{entry}</span>)}
                      </div>
                      {item.status === 'Đã gửi đề xuất' && (
                        <button type="button" className="primary-button small" onClick={() => onEventAccept(item.id)}>
                          Chấp nhận đề xuất
                        </button>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </Suspense>
      </div>
    </ReservationDialog>
  )
}
