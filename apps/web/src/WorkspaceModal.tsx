import { Suspense, lazy, useState } from 'react'
import { ReservationDialog, localizeOccasion } from '@dinevina/shared'
import type { EventRequest } from '@dinevina/shared'
import { useT } from './i18n'

const CustomerReservations = lazy(() => import('./CustomerReservations'))

const EVENT_STATUS_EN: Record<EventRequest['status'], string> = {
  'Đã gửi': 'Sent',
  'Cần làm rõ': 'Needs details',
  'Đã gửi đề xuất': 'Proposal sent',
  'Đã chấp nhận': 'Accepted',
}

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
  const { locale, t } = useT()
  const [tab, setTab] = useState<'bookings' | 'events'>('bookings')
  const tabs: Array<{ key: typeof tab; label: string }> = [
    { key: 'bookings', label: t('ws.tabBookings') },
    { key: 'events', label: t('ws.tabEvents') },
  ]

  return (
    <ReservationDialog className="feature-modal workspace-modal" label={t('ws.label')} onClose={onClose}>
      <div className="feature-modal-header">
        <p className="eyebrow">{t('ws.label')}</p>
        <h2>{t('ws.title')}</h2>
      </div>
      <div className="modal-tabs" role="tablist" aria-label={t('ws.tabsLabel')}>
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
        <Suspense fallback={<p className="staff-empty" role="status">{t('ws.loading')}</p>}>
          {tab === 'bookings' && (
            <CustomerReservations customerId={customerId} initialId={initialReservationId} />
          )}
          {tab === 'events' && (
            <div>
              <div className="detail-section-heading">
                <div>
                  <h3>{t('ws.eventsHeading')}</h3>
                  <p>{t('ws.eventsSub')}</p>
                </div>
                <span>{t('ws.eventsCount', { count: events.length })}</span>
              </div>
              <div className="event-request-list">
                {events.length === 0 ? (
                  <div className="empty-inline">{t('ws.eventsEmpty')}</div>
                ) : (
                  events.map((item) => (
                    <article key={item.id}>
                      <div className="record-title">
                        <h4>{localizeOccasion(item.occasion, locale)} · {item.venueName}</h4>
                        <span className="status-chip confirmed">{locale === 'en' ? EVENT_STATUS_EN[item.status] : item.status}</span>
                      </div>
                      <p>{item.date} · {t('results.guests', { count: item.guests })} · {item.budget}</p>
                      <div className="event-thread">
                        {item.messages.map((entry) => <span key={entry}>{entry}</span>)}
                      </div>
                      {item.status === 'Đã gửi đề xuất' && (
                        <button type="button" className="primary-button small" onClick={() => onEventAccept(item.id)}>
                          {t('ws.acceptProposal')}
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
