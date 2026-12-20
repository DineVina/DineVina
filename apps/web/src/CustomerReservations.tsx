import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ReservationApiError, bookingDateLabel, cancelReservation, deadlineLabel,
  getReservation, listReservations, reservationError, statusLabel,
} from '@dinevina/shared'
import type { Reservation } from '@dinevina/shared'
import { useT } from './i18n'

function Status({ status }: { status: string }) {
  const { locale } = useT()
  const className = status === 'Confirmed' ? 'confirmed' : status === 'Pending confirmation' ? 'pending' : ''
  return <span className={`status-chip ${className}`}>{statusLabel(status, locale)}</span>
}

function cancellationCutoff(reservation: Reservation) {
  return reservation.status === 'Confirmed' ? Date.parse(reservation.cancellation_deadline) : null
}

function ReservationSchedule({ reservation }: { reservation: Reservation }) {
  const { t } = useT()
  return <>{bookingDateLabel(reservation.reserved_date)} · {reservation.reserved_time} · {t('booking.guestsShort', { count: reservation.party_size })}</>
}

const sampleReservationId = 'ui-confirmed-reservation'

export default function CustomerReservations({ customerId, initialId }: {
  customerId: string
  initialId: string | null
}) {
  const [page, setPage] = useState(1)
  const [sample, setSample] = useState<Reservation | null>(null)
  const [selection, setSelection] = useState<{ id: string; cancel: boolean } | null>(
    initialId ? { id: initialId, cancel: false } : null,
  )
  function cancelSample(reason: string) {
    setSample((current) => current && ({
      ...current,
      status: 'Cancelled by customer',
      status_history: [...current.status_history, {
        id: 'sample-cancelled', to_state: 'Cancelled by customer', actor_role: 'customer', reason, created_at: new Date().toISOString(),
      }],
    }))
  }

  return selection
    ? <ReservationDetail key={selection.id} customerId={customerId} id={selection.id} startCancellation={selection.cancel}
        sample={selection.id === sample?.id ? sample : null} onCancelSample={cancelSample} onBack={() => setSelection(null)} />
    : <ReservationList key={page} customerId={customerId} page={page} sample={sample}
        onPageChange={setPage} onSelect={(id, cancel = false) => setSelection({ id, cancel })} />
}

function ReservationList({ customerId, page, sample, onPageChange, onSelect }: {
  customerId: string; page: number; sample: Reservation | null
  onPageChange: (page: number) => void; onSelect: (id: string, cancel?: boolean) => void
}) {
  const { locale, t } = useT()
  const [data, setData] = useState<Awaited<ReturnType<typeof listReservations>> | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [revision, setRevision] = useState(0)

  const reload = () => { setData(null); setErrorMessage(''); setRevision((v) => v + 1) }

  useEffect(() => {
    const controller = new AbortController()
    listReservations(customerId, page, controller.signal).then((next) => {
      if (!controller.signal.aborted) setData(next)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setErrorMessage(reservationError(error, t('res.loadError'), locale))
    })
    return () => controller.abort()
  }, [customerId, page, revision, locale, t])

  const savedItems = data?.items.filter((item) => !sample || item.reservation_code !== 'DV-FB5CC7') ?? []
  const items = sample && page === 1 ? [sample, ...savedItems] : savedItems

  return (
    <section aria-labelledby="customer-reservations-title">
      <div className="detail-section-heading">
        <div>
          <h3 id="customer-reservations-title">{t('res.heading')}</h3>
          <p>{t('res.sub')}</p>
        </div>
        {data && <button className="outline-button" type="button" onClick={reload}>{t('res.refresh')}</button>}
      </div>
      {errorMessage ? (
        <div className="reservation-options">
          <p className="reservation-error" role="alert">{errorMessage}</p>
          <button type="button" className="outline-button" onClick={reload}>{t('results.retry')}</button>
        </div>
      ) : !data && <p role="status">{t('res.loading')}</p>}
      {data && items.length === 0 && <p className="empty-inline">{t('res.empty')}</p>}
      {items.length > 0 && (
        <ul className="customer-reservation-list">
          {items.map((item) => {
            const cutoff = cancellationCutoff(item)
            const canCancel = cutoff !== null && Date.now() <= cutoff
            return (
              <li key={item.id}>
                <div><h4>{item.venue_name || t('res.fallbackVenue')}</h4><p><ReservationSchedule reservation={item} /> · {t('res.code', { code: item.reservation_code })}{item.id === sampleReservationId && ` · ${t('res.sample')}`}</p></div>
                <Status status={item.status} />
                <div className="reservation-row-actions">
                  <button type="button" className="outline-button" onClick={() => onSelect(item.id)} aria-label={t('res.viewDetailAria', { code: item.reservation_code })}>{t('res.viewDetail')}</button>
                  {canCancel && (
                    <button type="button" className="outline-button cancel-booking-button" onClick={() => onSelect(item.id, true)}
                      aria-label={t('res.cancelAria', { code: item.reservation_code })}>{t('res.cancel')}</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {data && data.total > data.page_size && (
        <nav className="reservation-options" aria-label={t('res.pagesLabel')}>
          <button type="button" className="outline-button" disabled={data.page <= 1} onClick={() => onPageChange(data.page - 1)}>{t('res.prevPage')}</button>
          <span>{t('res.pageInfo', { page: data.page, total: Math.ceil(data.total / data.page_size) })}</span>
          <button type="button" className="outline-button" disabled={data.page * data.page_size >= data.total} onClick={() => onPageChange(data.page + 1)}>{t('res.nextPage')}</button>
        </nav>
      )}
    </section>
  )
}

function ReservationDetail({ customerId, id, startCancellation, sample, onCancelSample, onBack }: {
  customerId: string; id: string; startCancellation: boolean; sample: Reservation | null
  onCancelSample: (reason: string) => void; onBack: () => void
}) {
  const { locale, t } = useT()
  const actorLabels: Record<string, string> = {
    customer: t('res.actorCustomer'),
    partner_staff: t('res.actorPartner'),
    administrator: t('res.actorAdmin'),
    system: t('res.actorSystem'),
  }
  const [loadedReservation, setReservation] = useState<Reservation | null>(null)
  const reservation = sample ?? loadedReservation
  const isSample = sample !== null
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  const [cancelOpen, setCancelOpen] = useState(startCancellation)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [invalidReason, setInvalidReason] = useState(false)
  const [cutoffHotline, setCutoffHotline] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now)
  const writing = useRef(false)
  const cutoff = reservation ? cancellationCutoff(reservation) : null

  const reload = () => { setReservation(null); setLoadError(''); setRevision((v) => v + 1) }

  useEffect(() => {
    if (isSample) return
    const controller = new AbortController()
    getReservation(customerId, id, controller.signal).then((value) => {
      if (!controller.signal.aborted) { setNow(Date.now()); setReservation(value) }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(reservationError(error, t('res.detailLoadError'), locale))
    })
    return () => controller.abort()
  }, [customerId, id, isSample, revision, locale, t])

  useEffect(() => {
    if (cutoff === null || !Number.isFinite(cutoff) || cutoff < now) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(cutoff - now + 1, 2_147_483_647))
    return () => window.clearTimeout(timer)
  }, [cutoff, now])

  const canCancel = cutoff !== null && cutoffHotline === null && now <= cutoff

  async function cancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reservation || !canCancel || writing.current) return
    const cleanedReason = reason.trim()
    if (!cleanedReason) { setInvalidReason(true); return }
    if (isSample) { onCancelSample(cleanedReason); setCancelOpen(false); setReason(''); return }

    writing.current = true
    setCancelling(true)
    setActionError('')
    try {
      setReservation(await cancelReservation(customerId, id, cleanedReason))
      setCancelOpen(false)
      setReason('')
    } catch (error) {
      const outcomeUncertain = !(error instanceof ReservationApiError) || error.status >= 500
      const mustRefresh = outcomeUncertain || (error instanceof ReservationApiError && [403, 404, 409].includes(error.status))
      if (error instanceof ReservationApiError && error.detail.code === 'CANCELLATION_CUTOFF_PASSED') {
        setCutoffHotline(error.detail.venue_hotline ?? reservation.venue_hotline)
      }
      setActionError(reservationError(error, t('res.cancelError'), locale))
      if (mustRefresh) {
        try {
          const latest = await getReservation(customerId, id)
          setNow(Date.now())
          setReservation(latest)
          if (latest.status !== 'Confirmed') { setCancelOpen(false); setReason('') }
          if (outcomeUncertain && latest.status === 'Cancelled by customer') setActionError('')
          if (outcomeUncertain && latest.status === 'Confirmed') setActionError(t('res.stillConfirmed'))
        } catch (refreshError) {
          setReservation(null)
          setLoadError(reservationError(refreshError, t('res.verifyReload'), locale))
        }
      }
    } finally {
      writing.current = false
      setCancelling(false)
    }
  }

  const hotline = cutoffHotline ?? reservation?.venue_hotline
  return (
    <section aria-labelledby="reservation-details-title" className="customer-reservation-detail">
      <div className="reservation-options">
        <button className="outline-button" type="button" onClick={onBack} disabled={cancelling}>{t('res.back')}</button>
        {reservation && !isSample && <button className="outline-button" type="button" onClick={reload} disabled={cancelling}>{t('res.refresh')}</button>}
      </div>
      <h3 id="reservation-details-title">{reservation?.venue_name || t('res.detailTitle')}</h3>
      {loadError ? (
        <div className="reservation-options">
          <p className="reservation-error" role="alert">{loadError}</p>
          <button type="button" className="outline-button" onClick={reload}>{t('results.retry')}</button>
        </div>
      ) : !reservation ? <p role="status">{t('res.detailLoading')}</p> : (
        <>
          <p><ReservationSchedule reservation={reservation} /> · <b>{t('res.code', { code: reservation.reservation_code })}</b></p>
          <div role="status"><Status status={reservation.status} /></div>
          {isSample && <p>{t('res.sample')}</p>}
          {reservation.special_requests && <p>{t('res.specialRequests')} {reservation.special_requests}</p>}
          {reservation.status === 'Pending confirmation' && <p>{t('res.pendingNote', { deadline: deadlineLabel(reservation.response_deadline, locale) })}</p>}
          {reservation.status === 'Confirmed' && <p>{t('res.confirmedDeadline', { deadline: deadlineLabel(reservation.cancellation_deadline, locale) })}</p>}
          {reservation.status === 'Confirmed' && !canCancel && !cancelling && (
            <p>{t('res.cutoffPassed')}{hotline && <> {t('res.contactVenue')} <a href={`tel:${hotline.replace(/[^\d+]/g, '')}`}>{hotline}</a>.</>}</p>
          )}
          {actionError && <p className="reservation-error" role="alert">{actionError}</p>}
          {canCancel && !cancelOpen && <button className="outline-button cancel-booking-button" type="button" onClick={() => setCancelOpen(true)}>{t('res.cancel')}</button>}
          {canCancel && cancelOpen && (
            <form className="reservation-cancel-form" onSubmit={cancel}>
              <fieldset className="reservation-fields" disabled={cancelling}>
                <legend>{t('res.cancelLegend', { code: reservation.reservation_code })}</legend>
                <label>{t('res.cancelReasonLabel')}
                  <textarea required maxLength={500} autoFocus value={reason} aria-invalid={invalidReason} aria-describedby={invalidReason ? 'cancel-reason-error' : undefined} onChange={(event) => { setReason(event.target.value); setInvalidReason(false) }} />
                </label>
                {invalidReason && <p id="cancel-reason-error" className="reservation-error" role="alert">{t('res.cancelReasonError')}</p>}
                <div className="reservation-options">
                  <button type="button" className="outline-button" onClick={() => { setCancelOpen(false); setReason(''); setInvalidReason(false) }}>{t('res.keepBooking')}</button>
                  <button className="primary-button" type="submit">{cancelling ? t('res.cancelling') : t('res.confirmCancel')}</button>
                </div>
              </fieldset>
            </form>
          )}
          <section className="reservation-history" aria-label={t('res.historyTitle')}>
            <h4>{t('res.historyTitle')}</h4>
            {reservation.status_history.length === 0 && <p>{t('res.historyEmpty')}</p>}
            <ol>
              {reservation.status_history.map((entry) => (
                <li key={entry.id}>
                  <b>{statusLabel(entry.to_state, locale)}</b>
                  <span>{deadlineLabel(entry.created_at, locale)} · {actorLabels[entry.actor_role] ?? entry.actor_role}</span>
                  {entry.reason && <p>{entry.reason}</p>}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </section>
  )
}
