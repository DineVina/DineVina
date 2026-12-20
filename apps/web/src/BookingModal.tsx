import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ReservationApiError, ReservationDialog, bookingDateLabel, deadlineLabel, loadAvailability,
  localizeAddress, localizeDistrict, reservationError, reservationKey, statusLabel, submitReservation, todayInVietnam,
} from '@dinevina/shared'
import type { AvailabilitySlot, BookingLocation, Reservation, ReservationRequest } from '@dinevina/shared'
import BookingCriteriaFields from './BookingCriteriaFields'
import { useT } from './i18n'

export type BookingCriteria = { date: string; partySize: number; preferredTime: string }

type Availability =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; slots: AvailabilitySlot[] }
  | { status: 'error'; message: string }

const isBookable = (slot: AvailabilitySlot) => slot.status.toLowerCase() === 'available' && !slot.is_blocked
const minutesAt = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }

function BookingSummary({ criteria, time }: { criteria: BookingCriteria; time?: string }) {
  const { t } = useT()
  return (
    <dl className="booking-summary">
      <div><dt>{t('booking.dateLabel')}</dt><dd>{bookingDateLabel(criteria.date)}</dd></div>
      <div><dt>{t('booking.guestsLabel')}</dt><dd>{t('booking.guestsValue', { count: criteria.partySize })}</dd></div>
      {(time || criteria.preferredTime) && (
        <div><dt>{t(time ? 'booking.timeLabel' : 'booking.preferredTimeLabel')}</dt><dd>{time || criteria.preferredTime}</dd></div>
      )}
    </dl>
  )
}

export default function BookingModal({ venue, initialCriteria, customer, signedIn, visible, onSignIn, onClose, onTrack, onFindOther, onChangeBranch, demoSlots }: {
  venue: BookingLocation; demoSlots?: AvailabilitySlot[]; initialCriteria?: BookingCriteria
  customer: { id: string; name: string } | null; signedIn: boolean; visible: boolean
  onSignIn: () => void; onClose: () => void; onTrack: (id: string) => void
  onFindOther: (criteria: BookingCriteria) => void; onChangeBranch?: (criteria: BookingCriteria) => void
}) {
  const { locale, t } = useT()
  const today = todayInVietnam()
  const maximumPartySize = Math.min(venue.maxCapacity ?? 50, 50)
  const [date, setDate] = useState(initialCriteria?.date && initialCriteria.date >= today ? initialCriteria.date : today)
  const [guests, setGuests] = useState(String(initialCriteria?.partySize ?? Math.min(2, maximumPartySize)))
  const [preferredTime, setPreferredTime] = useState(initialCriteria?.preferredTime ?? '')
  const [query, setQuery] = useState<BookingCriteria | null>(null)
  const [availability, setAvailability] = useState<Availability>({ status: 'idle' })
  const [time, setTime] = useState('')
  const [contactName, setContactName] = useState<string | null>(null)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<Reservation | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [phoneError, setPhoneError] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const attempt = useRef<{ customerId: string; payload: string; key: string } | null>(null)
  const writing = useRef(false)
  const stepHeading = useRef<HTMLHeadingElement>(null)

  const steps = [t('booking.step1'), t('booking.step2'), t('booking.step3')]
  const isDemo = demoSlots !== undefined
  const step = time && query ? 3 : query ? 2 : 1
  const slots = availability.status === 'ready' ? availability.slots : []
  const bookable = slots.filter(isBookable)
  const unavailablePreference = Boolean(query?.preferredTime && !bookable.some((slot) => slot.time === query.preferredTime))
  const orderedSlots = query?.preferredTime
    ? [...slots].sort((left, right) => {
        const preferred = minutesAt(query.preferredTime)
        return Number(isBookable(right)) - Number(isBookable(left))
          || Math.abs(minutesAt(left.time) - preferred) - Math.abs(minutesAt(right.time) - preferred)
      })
    : slots
  const displayedSlots = orderedSlots.filter((slot) => !suggestions.includes(slot.time))

  useEffect(() => { if (visible && step > 1) stepHeading.current?.focus() }, [step, visible])

  useEffect(() => {
    if (!query) return
    if (demoSlots !== undefined) { setAvailability({ status: 'ready', slots: demoSlots }); return }
    const controller = new AbortController()
    loadAvailability(venue.id, query.date, query.partySize, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setAvailability({ status: 'ready', slots: next }) })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setAvailability({ status: 'error', message: reservationError(error, t('booking.loadSlotsError'), locale) })
        }
      })
    return () => controller.abort()
  }, [query, venue.id, demoSlots, locale, t])

  const chooseTime = (nextTime: string) => { setTime(nextTime); setErrorMessage(''); setSuggestions([]) }
  const editCriteria = () => { setQuery(null); setAvailability({ status: 'idle' }); chooseTime('') }
  const search = (criteria: BookingCriteria) => { setAvailability({ status: 'loading' }); chooseTime(''); setQuery(criteria) }

  function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (date < todayInVietnam()) { setErrorMessage(t('booking.pastDateError')); return }
    search({ date, partySize: Number(guests), preferredTime })
  }

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isDemo || !customer || !time || !query || writing.current) return
    const name = (contactName ?? customer.name).trim()
    const normalizedPhone = phone.replace(/[\s.()-]/g, '')
    if (!name) { setErrorMessage(t('booking.nameError')); return }
    if (!/^(?:0|\+84)\d{9,10}$/.test(normalizedPhone)) { setPhoneError(true); return }

    const request: ReservationRequest = {
      venue_id: venue.id, reserved_date: query.date, reserved_time: time, party_size: query.partySize,
      customer_name: name, customer_phone: normalizedPhone, customer_email: email.trim() || undefined, special_requests: note.trim(),
    }
    const payload = JSON.stringify(request)
    if (attempt.current?.payload !== payload || attempt.current.customerId !== customer.id) {
      attempt.current = { customerId: customer.id, payload, key: reservationKey() }
    }
    writing.current = true
    setSubmitting(true)
    setErrorMessage('')
    try {
      setResult(await submitReservation(customer.id, request, attempt.current.key))
      attempt.current = null
    } catch (error) {
      const uncertain = !(error instanceof ReservationApiError) || error.status >= 500
      setErrorMessage(reservationError(error, uncertain ? t('booking.uncertainError') : t('booking.submitError'), locale))
      if (error instanceof ReservationApiError && ['SLOT_FULL', 'SLOT_BLOCKED', 'VENUE_CLOSED', 'INVALID_SLOT', 'PAST_DATETIME', 'VENUE_NOT_FOUND'].includes(error.detail.code ?? '')) {
        setTime('')
        setSuggestions(error.detail.suggested_slots ?? [])
        setAvailability({
          status: 'ready',
          slots: error.detail.code === 'SLOT_FULL'
            ? slots.map((s) => (s.time === time ? { ...s, status: 'Sold out' } : s))
            : error.detail.code === 'SLOT_BLOCKED'
              ? slots.map((s) => (s.time === time ? { ...s, status: 'Blocked', is_blocked: true } : s))
              : [],
        })
      }
    } finally {
      writing.current = false
      setSubmitting(false)
    }
  }

  return (
    <ReservationDialog label={t('booking.dialogLabel')} className="booking-modal" visible={visible} busy={submitting} onClose={onClose}>
      <div className="booking-layout">
        <aside className="booking-venue-panel" aria-label={t('booking.venuePanelLabel')}>
          <div className="booking-venue-photo">
            {venue.image && <img src={venue.image} alt="" onError={(event) => { event.currentTarget.hidden = true }} />}
          </div>
          <div>
            <p className="eyebrow">{isDemo ? t('booking.demoEyebrow') : t('booking.dialogLabel')}</p>
            <h2>{venue.name}</h2>
            <p className="booking-venue-address">{venue.address ? localizeAddress(venue.address, locale) : localizeDistrict(venue.area, locale)}</p>
            {onChangeBranch && !result && (
              <button type="button" className="outline-button booking-change-location" disabled={submitting}
                onClick={() => onChangeBranch({ date, partySize: query?.partySize ?? (Number(guests) || 2), preferredTime: time || preferredTime })}>
                {t('booking.changeBranch')}
              </button>
            )}
          </div>
        </aside>

        <div className="booking-main">
          {result ? (
            <div className="booking-success" role="status">
              <span aria-hidden="true">✓</span>
              <h3>{t('booking.successTitle', { code: result.reservation_code })}</h3>
              <p><b>{statusLabel(result.status, locale)}</b> · {bookingDateLabel(result.reserved_date)} · {result.reserved_time} · {t('booking.guestsShort', { count: result.party_size })}</p>
              {result.status === 'Pending confirmation' && <p>{t('booking.pendingDeadline', { deadline: deadlineLabel(result.response_deadline, locale) })}</p>}
              <button type="button" className="primary-button" onClick={() => onTrack(result.id)}>{t('booking.trackButton')}</button>
            </div>
          ) : (
            <>
              <ol className="booking-steps" aria-label={t('booking.stepsLabel')}>
                {steps.map((label, index) => (
                  <li key={index} aria-current={step === index + 1 ? 'step' : undefined}>
                    <span aria-hidden="true">{index + 1}</span>{label}
                  </li>
                ))}
              </ol>

              {step === 1 && (
                <form onSubmit={lookup}>
                  <fieldset className="reservation-fields">
                    <legend>{t('booking.whenLegend')}</legend>
                    <BookingCriteriaFields
                      date={date} today={today} openingHours={venue.hours} preferredTime={preferredTime}
                      guests={guests} capacity={maximumPartySize} onDate={setDate} onTime={setPreferredTime} onGuests={setGuests}
                    />
                    {errorMessage && <p className="reservation-error" role="alert">{errorMessage}</p>}
                    <button className="primary-button full" type="submit">{t('booking.findTable')}</button>
                  </fieldset>
                </form>
              )}

              {step === 2 && query && (
                <section className="booking-step-content" aria-busy={availability.status === 'loading'}>
                  <h3 ref={stepHeading} tabIndex={-1}>{t('booking.step2')}</h3>
                  <BookingSummary criteria={query} />
                  {availability.status === 'loading' && <p role="status">{t('booking.checkingSlots')}</p>}
                  {availability.status === 'error' && <p className="reservation-error" role="alert">{availability.message}</p>}
                  {errorMessage && <p className="reservation-error" role="alert">{errorMessage}</p>}
                  {availability.status === 'ready' && (
                    <>
                      {suggestions.length > 0 && (
                        <div className="reservation-options" role="group" aria-label={t('booking.altTimesLabel')}>
                          <span>{t('booking.nearestSlots')}</span>
                          {suggestions.map((slot) => <button type="button" className="outline-button" key={slot} onClick={() => chooseTime(slot)}>{slot}</button>)}
                        </div>
                      )}
                      {unavailablePreference && bookable.length > 0 && (
                        <p role="status">{t('booking.prefUnavailable', { time: query.preferredTime })}</p>
                      )}
                      {displayedSlots.length > 0 && (
                        <div className="reservation-slots" role="group" aria-label={t('booking.selectTimeGroup')}>
                          {displayedSlots.map((slot) => (
                            <button type="button" key={slot.time} disabled={!isBookable(slot)}
                              data-preferred={slot.time === query.preferredTime && isBookable(slot) ? 'true' : undefined}
                              onClick={() => chooseTime(slot.time)}>
                              <b>{slot.time}</b>
                              {!isBookable(slot) && (
                                <span>
                                  {slot.status === 'Blocked' || slot.is_blocked ? t('booking.slotBlocked')
                                    : slot.status === 'Past' ? t('booking.slotPast')
                                      : slot.status === 'Sold out' ? t('booking.slotSoldOut')
                                        : t('booking.slotUnavailable')}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                      {bookable.length === 0 && suggestions.length === 0 && <p role="status">{t('booking.noSlotsForParty', { count: query.partySize })}</p>}
                      {bookable.length > 0 && <p className="booking-availability-note">{t(isDemo ? 'booking.demoSlotsNote' : 'booking.vnTimeNote')}</p>}
                    </>
                  )}
                  <div className="reservation-options booking-step-actions">
                    <button type="button" className="outline-button" onClick={editCriteria}>{t('booking.editCriteria')}</button>
                    {availability.status === 'error' && <button type="button" className="primary-button" onClick={() => search({ ...query })}>{t('results.retry')}</button>}
                    {!isDemo && availability.status === 'ready' && (bookable.length === 0 || unavailablePreference || Boolean(errorMessage)) && (
                      <button type="button" className="outline-button" onClick={() => onFindOther(query)}>{t('booking.findOtherVenue')}</button>
                    )}
                  </div>
                </section>
              )}

              {step === 3 && query && (
                <section className="booking-confirmation">
                  <div className="booking-step-content">
                    <h3 ref={stepHeading} tabIndex={-1}>{t('booking.reviewHeading')}</h3>
                    <BookingSummary criteria={query} time={time} />
                    <button type="button" className="outline-button" disabled={submitting} onClick={() => chooseTime('')}>{t('booking.pickAnotherTime')}</button>
                    {errorMessage && <p className="reservation-error" role="alert">{errorMessage}</p>}
                  </div>
                  {isDemo ? (
                    <div className="booking-step-content">
                      <p role="status">{t('booking.demoPreviewNote')}</p>
                      <button type="button" className="primary-button" onClick={onClose}>{t('booking.endDemo')}</button>
                    </div>
                  ) : customer ? (
                    <form onSubmit={book}>
                      <fieldset className="reservation-fields" disabled={submitting}>
                        <legend>{t('booking.infoLegend', { time })}</legend>
                        <div className="form-grid">
                          <label>{t('booking.fullName')}<input required autoComplete="name" maxLength={120} value={contactName ?? customer.name} onChange={(event) => setContactName(event.target.value)} /></label>
                          <label>{t('booking.phone')}
                            <input required type="tel" autoComplete="tel" maxLength={32} aria-invalid={phoneError} aria-describedby={phoneError ? 'booking-phone-error' : undefined} value={phone} onChange={(event) => { setPhone(event.target.value); setPhoneError(false) }} />
                            {phoneError && <span id="booking-phone-error" className="reservation-error" role="alert">{t('booking.phoneError')}</span>}
                          </label>
                        </div>
                        <label>{t('booking.emailOptional')}<input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                        <label>{t('booking.noteOptional')}
                          <textarea placeholder={t('booking.notePlaceholder')} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
                        </label>
                        <p className="demo-note">{t('booking.responseNote')}</p>
                        <button type="submit" className="primary-button full">{submitting ? t('booking.submitting') : t('booking.submit')}</button>
                      </fieldset>
                    </form>
                  ) : (
                    <div className="booking-sign-in">
                      <button type="button" className="primary-button" onClick={onSignIn}>{t(signedIn ? 'booking.switchToCustomer' : 'booking.signInToBook')}</button>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </ReservationDialog>
  )
}
