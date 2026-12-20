import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import PartnerReasonCard, { REASON_ACTION_CONFIG } from './PartnerReasonCard'
import type { ReasonActionMode } from './PartnerReasonCard'
import PartnerReservationCard from './PartnerReservationCard'
import PartnerScopePanel from './PartnerScopePanel'
import {
  ALL_RESERVATION_STATUSES,
  FALLBACK_DEMO_VENUES,
  cancelPartnerReservation,
  checkInPartnerReservation,
  confirmPartnerReservation,
  declinePartnerReservation,
  formatStaffApiError,
  getStatusMeta,
  listPartnerReservations,
  markPartnerNoShow,
  probeRbacAccess,
} from '@dinevina/shared'
import type { PartnerActor, RbacProbeResult, StaffReservation, StaffVenueOption } from '@dinevina/shared'

type PartnerReservationsProps = {
  staffName: string
  initialActor?: PartnerActor
  venues: StaffVenueOption[]
  onActorChange?: (next: PartnerActor) => void
  onNotify?: (title: string, message: string) => void
}

export default function PartnerReservations({
  staffName,
  initialActor,
  venues,
  onActorChange,
  onNotify,
}: PartnerReservationsProps) {
  const venueOptions = useMemo(() => (venues.length > 0 ? venues : FALLBACK_DEMO_VENUES), [venues])
  const venueNameMap = useMemo(() => new Map(venueOptions.map((item) => [item.id, item.name])), [venueOptions])

  const [staffId, setStaffId] = useState(initialActor?.userId || 'partner-001')
  const [ownedVenues, setOwnedVenues] = useState<string[]>(
    initialActor?.venueIds ?? ['v-hcmc-001', 'v-hcmc-002'],
  )

  useEffect(() => {
    if (initialActor) {
      setStaffId(initialActor.userId)
      setOwnedVenues(initialActor.venueIds)
    }
  }, [initialActor])
  const [venueFilter, setVenueFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<StaffReservation[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [feedback, setFeedback] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [actionTarget, setActionTarget] = useState<{
    reservation: StaffReservation
    mode: ReasonActionMode
  } | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [rbacProbe, setRbacProbe] = useState<RbacProbeResult | null>(null)
  const [probing, setProbing] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  const actor = useMemo(() => ({ userId: staffId, venueIds: ownedVenues }), [staffId, ownedVenues])
  const refreshQueue = useCallback(() => setReloadTick((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setErrorMessage('')

    listPartnerReservations(
      actor,
      {
        venueId: venueFilter || undefined,
        status: statusFilter || undefined,
        reservedDate: dateFilter || undefined,
        page,
        pageSize: 15,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return
        setItems(res.items)
        setTotal(res.total)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setItems([])
        setTotal(0)
        setErrorMessage(
          formatStaffApiError(error, 'Không tải được hàng chờ đặt bàn của nhà hàng.'),
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [actor, venueFilter, statusFilter, dateFilter, page, reloadTick])

  function toggleOwnedVenue(venueId: string) {
    const next = ownedVenues.includes(venueId)
      ? ownedVenues.filter((id) => id !== venueId)
      : [...ownedVenues, venueId]
    setPage(1)
    setActionTarget(null)
    setOwnedVenues(next)
    onActorChange?.({ userId: staffId.trim() || 'partner-demo', venueIds: next })
  }

  function commitStaffId() {
    const cleanId = staffId.trim()
    if (!cleanId) return
    setPage(1)
    setActionTarget(null)
    onActorChange?.({ userId: cleanId, venueIds: ownedVenues })
  }

  function applyUpdatedReservation(updated: StaffReservation, successText: string) {
    setItems((current) => current.map((row) => (row.id === updated.id ? updated : row)))
    setExpandedId(updated.id)
    setFeedback(successText)
    setErrorMessage('')
    onNotify?.('Cập nhật đặt bàn đối tác', `${updated.reservation_code}: ${successText}`)
  }

  async function handleQuickAction(reservation: StaffReservation, action: 'confirm' | 'check-in') {
    setBusyId(reservation.id)
    setFeedback('')
    setErrorMessage('')
    try {
      const updated =
        action === 'confirm'
          ? await confirmPartnerReservation(actor, reservation.id)
          : await checkInPartnerReservation(actor, reservation.id)
      const label =
        action === 'confirm'
          ? `Đã xác nhận đơn ${updated.reservation_code}.`
          : `Đã check-in hoàn tất đơn ${updated.reservation_code}.`
      applyUpdatedReservation(updated, label)
    } catch (error) {
      setErrorMessage(
        formatStaffApiError(error, 'Thao tác không thành công. Đang tải lại trạng thái.'),
      )
      refreshQueue()
    } finally {
      setBusyId(null)
    }
  }

  async function handleReasonSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!actionTarget) return

    const cfg = REASON_ACTION_CONFIG[actionTarget.mode]
    const cleaned = reasonInput.trim()
    if (cfg.required && !cleaned) {
      setReasonError('Vui lòng nhập lý do trước khi xác nhận.')
      return
    }

    setBusyId(actionTarget.reservation.id)
    setReasonError('')
    setErrorMessage('')
    setFeedback('')
    try {
      let updated: StaffReservation
      if (actionTarget.mode === 'decline') {
        updated = await declinePartnerReservation(actor, actionTarget.reservation.id, cleaned)
      } else if (actionTarget.mode === 'cancel') {
        updated = await cancelPartnerReservation(actor, actionTarget.reservation.id, cleaned, staffName)
      } else {
        updated = await markPartnerNoShow(actor, actionTarget.reservation.id, cleaned)
      }
      const statusMeta = getStatusMeta(updated.status)
      applyUpdatedReservation(updated, `Đơn ${updated.reservation_code} đã chuyển sang ${statusMeta.label}.`)
      setActionTarget(null)
      setReasonInput('')
    } catch (error) {
      setErrorMessage(formatStaffApiError(error, 'Không thể cập nhật trạng thái đơn đặt bàn.'))
      refreshQueue()
    } finally {
      setBusyId(null)
    }
  }

  async function runRbacProbe(kind: 'customer-role' | 'foreign-venue') {
    setProbing(true)
    try {
      if (kind === 'customer-role') {
        setRbacProbe(
          await probeRbacAccess({
            endpoint: '/api/partner/reservations',
            role: 'customer',
            userId: 'cust-probe-01',
          }),
        )
      } else {
        const unownedVenue = venueOptions.find((v) => !ownedVenues.includes(v.id))?.id || 'v-hcmc-003'
        setRbacProbe(
          await probeRbacAccess({
            endpoint: `/api/partner/reservations?venue_id=${encodeURIComponent(unownedVenue)}`,
            role: 'partner_staff',
            userId: staffId,
            partnerVenues: ownedVenues,
          }),
        )
      }
    } finally {
      setProbing(false)
    }
  }

  const pendingCount = items.filter((r) => r.status === 'Pending confirmation').length
  const confirmedCount = items.filter((r) => r.status === 'Confirmed').length
  const completedCount = items.filter((r) => r.status === 'Completed').length
  const totalPages = Math.max(1, Math.ceil(total / 15))

  return (
    <section className="staff-panel" aria-labelledby="partner-f5-heading">
      <div className="staff-header-row">
        <div>
          <h3 id="partner-f5-heading">Hàng chờ & xử lý đặt bàn</h3>
          <p className="staff-subtitle">
            Nhân viên phụ trách: <b>{staffName || 'Đối tác'}</b> · Đang quản lý{' '}
            <b>{ownedVenues.length}</b> nhà hàng
          </p>
        </div>
        <button type="button" className="outline-button" onClick={refreshQueue} disabled={loading}>
          {loading ? 'Đang tải…' : 'Làm mới hàng chờ'}
        </button>
      </div>

      <div className="dashboard-stats">
        <span><b>{total}</b>Tổng đơn trong bộ lọc</span>
        <span><b>{pendingCount}</b>Chờ xác nhận</span>
        <span><b>{confirmedCount}</b>Đã xác nhận</span>
        <span><b>{completedCount}</b>Đã hoàn tất</span>
      </div>

      <PartnerScopePanel
        staffId={staffId}
        onStaffIdChange={(value) => {
          setStaffId(value)
          setPage(1)
        }}
        onStaffIdCommit={commitStaffId}
        venueOptions={venueOptions}
        ownedVenues={ownedVenues}
        onToggleVenue={toggleOwnedVenue}
        probing={probing}
        rbacProbe={rbacProbe}
        onRunProbe={runRbacProbe}
      />

      <div className="staff-filter-bar">
        <label>
          <span>Lọc theo nhà hàng</span>
          <select value={venueFilter} onChange={(event) => { setVenueFilter(event.target.value); setPage(1); setActionTarget(null) }}>
            <option value="">Tất cả nhà hàng được quyền</option>
            {venueOptions.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.id} — {venue.name}
                {!ownedVenues.includes(venue.id) ? ' (Ngoài quyền → test 403)' : ''}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Trạng thái</span>
          <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); setActionTarget(null) }}>
            <option value="">Tất cả trạng thái</option>
            {ALL_RESERVATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {getStatusMeta(status).label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Ngày đặt bàn</span>
          <input type="date" value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setPage(1); setActionTarget(null) }} />
        </label>

        {(venueFilter || statusFilter || dateFilter) && (
          <button
            type="button"
            className="outline-button"
            onClick={() => { setVenueFilter(''); setStatusFilter(''); setDateFilter(''); setPage(1); setActionTarget(null) }}
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {feedback && <div className="staff-alert success" role="status">✓ {feedback}</div>}
      {errorMessage && (
        <div className="staff-alert error" role="alert">
          <span>! {errorMessage}</span>
          <button type="button" className="outline-button" onClick={refreshQueue}>Thử lại</button>
        </div>
      )}

      {actionTarget && (
        <PartnerReasonCard
          mode={actionTarget.mode}
          reservationCode={actionTarget.reservation.reservation_code}
          reasonInput={reasonInput}
          reasonError={reasonError}
          busy={busyId === actionTarget.reservation.id}
          onReasonChange={(value) => { setReasonInput(value); setReasonError('') }}
          onClose={() => { setActionTarget(null); setReasonInput(''); setReasonError('') }}
          onSubmit={handleReasonSubmit}
        />
      )}

      {loading ? (
        <p className="staff-empty" role="status">Đang tải danh sách đặt bàn từ API đối tác…</p>
      ) : items.length === 0 ? (
        <div className="staff-empty">Không có yêu cầu đặt bàn nào khớp với bộ lọc hiện tại.</div>
      ) : (
        <div className="staff-card-list">
          {items.map((item) => (
            <PartnerReservationCard
              key={item.id}
              item={item}
              venueLabel={item.venue_name || venueNameMap.get(item.venue_id) || item.venue_id}
              isBusy={busyId === item.id}
              isExpanded={expandedId === item.id}
              onQuickAction={handleQuickAction}
              onOpenReason={(reservation, mode) => {
                setActionTarget({ reservation, mode })
                setReasonInput('')
                setReasonError('')
              }}
              onToggleExpand={() => setExpandedId(expandedId === item.id ? null : item.id)}
            />
          ))}
        </div>
      )}

      {total > 15 && (
        <nav className="staff-pagination" aria-label="Phân trang hàng chờ đối tác">
          <button type="button" className="outline-button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Trang trước</button>
          <span>Trang {page} / {totalPages}</span>
          <button type="button" className="outline-button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Trang sau</button>
        </nav>
      )}
    </section>
  )
}
