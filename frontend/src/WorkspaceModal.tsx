import { Suspense, lazy, useState } from 'react'
import ReservationDialog from './ReservationDialog'
import type { EventRequest, UserRole, Venue } from './venueTypes'

const CustomerReservations = lazy(() => import('./CustomerReservations'))
const PartnerReservations = lazy(() => import('./PartnerReservations'))
const PartnerMenu = lazy(() => import('./PartnerMenu'))
const AdminReservations = lazy(() => import('./AdminReservations'))

export default function WorkspaceModal({
  role,
  userName,
  customerId,
  initialReservationId,
  venues,
  events,
  onClose,
  onEventAccept,
  onNotify,
  onOpenF7,
}: {
  role: UserRole
  userName: string
  customerId: string
  initialReservationId: string | null
  venues: Venue[]
  events: EventRequest[]
  onClose: () => void
  onEventAccept: (id: number) => void
  onNotify: (title: string, message: string) => void
  onOpenF7: () => void
}) {
  const initialTab = role === 'partner' ? 'partner' : role === 'admin' ? 'admin' : 'bookings'
  const [tab, setTab] = useState<'bookings' | 'events' | 'partner' | 'menu' | 'admin'>(initialTab)
  const tabs: Array<{ key: typeof tab; label: string }> = [{ key: 'events', label: 'Sự kiện' }]
  if (role === 'customer') tabs.unshift({ key: 'bookings', label: 'Đặt bàn' })
  if (role === 'partner') {
    tabs.unshift({ key: 'menu', label: 'Quản lý menu' })
    tabs.unshift({ key: 'partner', label: 'Xử lý đặt bàn' })
  }
  if (role === 'admin') tabs.unshift({ key: 'admin', label: 'Hỗ trợ đặt bàn' })

  const staffVenues = venues
    .filter((v): v is Venue & { id: string } => typeof v.id === 'string')
    .map((v) => ({ id: v.id, name: v.name }))

  return (
    <ReservationDialog className="feature-modal workspace-modal" label="Trung tâm DineVina" onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">Trung tâm DineVina</p>
        <h2>{role === 'partner' ? 'Vận hành nhà hàng' : role === 'admin' ? 'Kiểm duyệt nền tảng' : 'Hành trình của tôi'}</h2>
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
        {role === 'partner' && (
          <button type="button" onClick={onOpenF7}>
            Lịch mở cửa & Tổng quan ↗
          </button>
        )}
      </div>
      <div className="feature-modal-body workspace-body">
        <Suspense fallback={<p className="staff-empty" role="status">Đang tải không gian làm việc…</p>}>
          {tab === 'bookings' && role === 'customer' && (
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
          {tab === 'partner' && (
            <PartnerReservations staffName={userName} venues={staffVenues} onNotify={onNotify} />
          )}
          {tab === 'menu' && role === 'partner' && (
            <PartnerMenu staffName={userName} onNotify={onNotify} />
          )}
          {tab === 'admin' && (
            <AdminReservations adminName={userName} venues={staffVenues} />
          )}
        </Suspense>
      </div>
    </ReservationDialog>
  )
}
