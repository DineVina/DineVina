import { Suspense, lazy, useState } from 'react'
import { ReservationDialog } from '@dinevina/shared'

const CustomerEvents = lazy(() => import('./CustomerEvents'))
const CustomerReservations = lazy(() => import('./CustomerReservations'))

export default function WorkspaceModal({
  customerId,
  initialReservationId,
  onClose,
}: {
  customerId: string
  initialReservationId: string | null
  onClose: () => void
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
          {tab === 'events' && <CustomerEvents />}
        </Suspense>
      </div>
    </ReservationDialog>
  )
}
