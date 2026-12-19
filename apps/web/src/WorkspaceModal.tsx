import { Suspense, lazy, useState } from 'react'
import { ReservationDialog } from '@dinevina/shared'

const CustomerReservations = lazy(() => import('./CustomerReservations'))
const CustomerEventRequests = lazy(() => import('./CustomerEventRequests'))

export type WorkspaceTab = 'bookings' | 'events'

export default function WorkspaceModal({
  customerId,
  customerName,
  initialReservationId,
  initialTab = 'bookings',
  onClose,
  onNotify,
  onRequestEvent,
}: {
  customerId: string
  customerName: string
  initialReservationId: string | null
  initialTab?: WorkspaceTab
  onClose: () => void
  onNotify: (title: string, message: string) => void
  onRequestEvent: () => void
}) {
  const [tab, setTab] = useState<WorkspaceTab>(initialTab)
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
            <CustomerEventRequests customer={{ id: customerId, name: customerName }} onNotify={onNotify} onRequestEvent={onRequestEvent} />
          )}
        </Suspense>
      </div>
    </ReservationDialog>
  )
}
