import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  checkEventCapacity, closeEventInquiry, confirmEventInquiry, eventBucket, eventInquiryApiMode, eventInquiryErrorMessage,
  eventStatusLabel, eventStatusTone, latestProposal, listPartnerEventInquiries, requestEventClarification,
  sendEventProposal, shortDate, startEventReview, budgetRangeLabel, EventInquiryApiError,
} from '@dinevina/shared'
import type {
  CloseReasonCode, EventCapacityCheck, EventInquiry, EventProposalDraft, PartnerActor, PartnerEventBucket, StaffVenueOption,
} from '@dinevina/shared'
import PartnerEventComposer from './PartnerEventComposer'
import PartnerEventDetail from './PartnerEventDetail'
import type { DetailAction } from './PartnerEventDetail'
import { ClarifyDialog, CloseDialog } from './PartnerEventDialogs'

const BUCKETS: Array<{ key: PartnerEventBucket; label: string }> = [
  { key: 'open', label: 'Đang mở' },
  { key: 'confirmed', label: 'Đã chốt' },
  { key: 'closed', label: 'Đã đóng' },
]

type Banner = { tone: 'ok' | 'error'; title: string; body: string } | null

export default function PartnerEvents({
  actor: actorProp, staffName, venues, onNotify,
}: {
  actor: PartnerActor
  staffName: string
  venues: StaffVenueOption[]
  onNotify: (title: string, message: string) => void
}) {
  const venueKey = actorProp.venueIds.join(',')
  // The portal re-creates the actor object on every render; keep a stable copy for effects.
  const actor = useMemo<PartnerActor>(() => ({ userId: actorProp.userId, venueIds: venueKey ? venueKey.split(',') : [] }), [actorProp.userId, venueKey])
  const ownedVenues = useMemo(() => venues.filter((venue) => actor.venueIds.includes(venue.id)), [venues, actor.venueIds])
  const [venueId, setVenueId] = useState(actor.venueIds[0] ?? '')
  const [items, setItems] = useState<EventInquiry[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [bucket, setBucket] = useState<PartnerEventBucket>('open')
  const [selectedId, setSelectedId] = useState('')
  const [view, setView] = useState<'detail' | 'compose'>('detail')
  const [dialog, setDialog] = useState<'clarify' | 'close' | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [banner, setBanner] = useState<Banner>(null)
  const [capacity, setCapacity] = useState<EventCapacityCheck | null>(null)

  const load = useCallback(async () => {
    setLoadError('')
    try {
      setItems(await listPartnerEventInquiries(actor, staffName, venueId))
    } catch (error) {
      setLoadError(eventInquiryErrorMessage(error, 'Không tải được hộp yêu cầu tiệc.'))
    }
  }, [actor, staffName, venueId])

  useEffect(() => { setItems(null); void load() }, [load])

  const counts = useMemo(() => {
    const result: Record<PartnerEventBucket, number> = { open: 0, confirmed: 0, closed: 0 }
    items?.forEach((item) => { result[eventBucket(item.status)] += 1 })
    return result
  }, [items])
  const visible = (items ?? []).filter((item) => eventBucket(item.status) === bucket)
  const selected = (items ?? []).find((item) => item.id === selectedId) ?? null

  useEffect(() => {
    if (!selectedId && visible[0]) setSelectedId(visible[0].id)
  }, [selectedId, visible])

  useEffect(() => {
    setCapacity(null)
    if (!selected) return
    let active = true
    checkEventCapacity(actor, selected).then((result) => { if (active) setCapacity(result) }).catch(() => { if (active) setCapacity(null) })
    return () => { active = false }
  }, [actor, selected])

  function replace(updated: EventInquiry) {
    setItems((list) => (list ?? []).map((item) => (item.id === updated.id ? updated : item)))
  }

  async function open(item: EventInquiry) {
    setSelectedId(item.id)
    setView('detail')
    setBanner(null)
    setActionError('')
    if (item.status !== 'submitted') return
    try {
      replace(await startEventReview(actor, staffName, item.id))
    } catch (error) {
      setBanner({ tone: 'error', title: 'Không mở xem xét được', body: eventInquiryErrorMessage(error) })
    }
  }

  async function perform(task: () => Promise<EventInquiry>, success: Banner, notify?: [string, string]) {
    setBusy(true)
    setActionError('')
    try {
      const updated = await task()
      replace(updated)
      setBucket(eventBucket(updated.status)) // follow the inquiry when it moves to "Đã chốt" / "Đã đóng"
      setDialog(null)
      setView('detail')
      setBanner(success)
      if (notify) onNotify(notify[0], notify[1])
      return true
    } catch (error) {
      const message = eventInquiryErrorMessage(error)
      setActionError(message)
      if (error instanceof EventInquiryApiError && error.detail.code === 'CAPACITY_CONFLICT') {
        setBanner({ tone: 'error', title: `Không còn đủ sức chứa cho ngày ${shortDate(latestProposal(selected!)?.event_date ?? '')}`, body: message })
        setCapacity((current) => current && error.detail.available_seats !== undefined ? { ...current, available: error.detail.available_seats } : current)
      } else if (!dialog && view === 'detail') {
        setBanner({ tone: 'error', title: 'Không lưu được thay đổi', body: message })
      }
      return false
    } finally {
      setBusy(false)
    }
  }

  function onAction(action: DetailAction) {
    if (!selected) return
    setActionError('')
    if (action === 'clarify' || action === 'close') setDialog(action)
    else if (action === 'compose') { setBanner(null); setView('compose') }
    else {
      const version = latestProposal(selected)?.version ?? 0
      void perform(() => confirmEventInquiry(actor, staffName, selected.id, version),
        { tone: 'ok', title: 'Tiệc đã được xác nhận', body: 'Sức chứa đã được giữ, điều khoản đã khóa và hiển thị chỉ-đọc cho cả hai bên. Khách đã nhận thông báo.' },
        ['Đã xác nhận tiệc', `${selected.inquiry_code} · ${selected.customer_name}`])
    }
  }

  return (
    <div>
      <div className="partner-events-toolbar">
        <div className="detail-section-heading">
          <div>
            <h3>Yêu cầu tiệc (F6)</h3>
            <p>Xem xét yêu cầu, gửi đề xuất có phiên bản và xác nhận tiệc sau khi khách chấp nhận.</p>
          </div>
        </div>
        <select aria-label="Chọn nhà hàng" value={venueId} onChange={(event) => { setVenueId(event.target.value); setSelectedId('') }}>
            {(ownedVenues.length ? ownedVenues : actor.venueIds.map((id) => ({ id, name: id }))).map((venue) => (
              <option key={venue.id} value={venue.id}>{venue.name}</option>
            ))}
          </select>
      </div>
      {eventInquiryApiMode() === 'mock' && (
        <p className="event-hint">Đang dùng dữ liệu mẫu trên trình duyệt trong lúc chờ API F6.</p>
      )}

      {view === 'compose' && selected ? (
        <PartnerEventComposer
          inquiry={selected}
          venueCapacity={capacity?.capacity ?? Math.max(selected.party_size, 200)}
          busy={busy}
          error={actionError}
          onBack={() => { setView('detail'); setActionError('') }}
          onSubmit={(draft: EventProposalDraft) => void perform(() => sendEventProposal(actor, staffName, selected.id, draft),
            { tone: 'ok', title: 'Đã gửi đề xuất', body: 'Yêu cầu chuyển sang “Đã gửi đề xuất”. Khách sẽ nhận thông báo.' },
            ['Đã gửi đề xuất tiệc', `${selected.inquiry_code} · ${selected.customer_name}`])}
        />
      ) : (
        <div className="partner-events">
          <nav className="event-inbox" aria-label="Hộp yêu cầu tiệc">
            <h3>Hộp yêu cầu</h3>
            <div className="event-bucket-tabs" role="tablist" aria-label="Nhóm yêu cầu">
              {BUCKETS.map((item) => (
                <button key={item.key} type="button" role="tab" aria-selected={bucket === item.key} onClick={() => { setBucket(item.key); setSelectedId('') }}>
                  {item.label}<span>{counts[item.key]}</span>
                </button>
              ))}
            </div>
            {loadError ? (
              <div className="empty-inline" role="alert"><p>{loadError}</p><button type="button" className="event-secondary-button" onClick={() => void load()}>Thử lại</button></div>
            ) : items === null ? (
              <p className="staff-empty" role="status">Đang tải yêu cầu tiệc…</p>
            ) : visible.length === 0 ? (
              <div className="empty-inline">Không có yêu cầu nào trong nhóm này.</div>
            ) : (
              <ul className="event-inbox-list">
                {visible.map((item) => (
                  <li key={item.id}>
                    <button type="button" aria-current={item.id === selectedId} onClick={() => void open(item)}>
                      <b>{item.inquiry_code} · {item.occasion} {item.party_size} khách</b>
                      <small>{shortDate(item.preferred_date).slice(0, 5)} · {item.party_size} khách · {budgetRangeLabel(item.budget_min_vnd, item.budget_max_vnd)}</small>
                      <span className={`event-chip ${eventStatusTone(item.status)}`}>{eventStatusLabel(item.status, 'partner')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>
          {selected && eventBucket(selected.status) === bucket ? (
            <PartnerEventDetail inquiry={selected} busy={busy} capacity={capacity} banner={banner} onAction={onAction} />
          ) : (
            <section className="event-detail"><div className="empty-inline">Chọn một yêu cầu để xem chi tiết.</div></section>
          )}
        </div>
      )}

      {dialog === 'clarify' && selected && (
        <ClarifyDialog inquiry={selected} busy={busy} error={actionError} onCancel={() => { setDialog(null); setActionError('') }}
          onSubmit={(question) => void perform(() => requestEventClarification(actor, staffName, selected.id, question),
            { tone: 'ok', title: 'Đã gửi câu hỏi cho khách', body: 'Yêu cầu chuyển sang “Đã yêu cầu làm rõ”.' })} />
      )}
      {dialog === 'close' && selected && (
        <CloseDialog busy={busy} error={actionError} onCancel={() => { setDialog(null); setActionError('') }}
          onSubmit={(reason: CloseReasonCode, explanation) => void perform(() => closeEventInquiry(actor, staffName, selected.id, reason, explanation),
            { tone: 'ok', title: 'Đã đóng yêu cầu', body: 'Khách sẽ thấy lời giải thích của nhà hàng. Lịch sử được giữ nguyên.' })} />
      )}
    </div>
  )
}
