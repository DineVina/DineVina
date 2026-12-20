import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import AdminAuditDetail from './AdminAuditDetail'
import AdminScopePanel from './AdminScopePanel'
import {
  ALL_RESERVATION_STATUSES,
  FALLBACK_DEMO_VENUES,
  formatBookingDate,
  formatStaffApiError,
  getAdminReservationDetail,
  getStatusMeta,
  probeRbacAccess,
  searchAdminReservations,
} from '@dinevina/shared'
import type { RbacProbeResult, StaffReservation, StaffVenueOption } from '@dinevina/shared'

type AdminReservationsProps = {
  adminName: string
  initialAdminId?: string
  venues: StaffVenueOption[]
  onAdminIdApply?: (adminId: string) => void
}

export default function AdminReservations({
  adminName,
  initialAdminId,
  venues,
  onAdminIdApply,
}: AdminReservationsProps) {
  const venueOptions = useMemo(
    () => (venues.length > 0 ? venues : FALLBACK_DEMO_VENUES),
    [venues],
  )

  const [adminId, setAdminId] = useState(initialAdminId || 'admin-001')

  useEffect(() => {
    if (initialAdminId) setAdminId(initialAdminId)
  }, [initialAdminId])
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [venueFilter, setVenueFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<StaffReservation[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<StaffReservation | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  const [rbacProbe, setRbacProbe] = useState<RbacProbeResult | null>(null)
  const [probing, setProbing] = useState(false)
  const [reloadTick, setReloadTick] = useState(0)

  const actor = useMemo(() => ({ userId: adminId }), [adminId])

  const refreshList = useCallback(() => {
    setReloadTick((value) => value + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setErrorMessage('')

    searchAdminReservations(
      actor,
      {
        q: appliedQuery || undefined,
        venueId: venueFilter || undefined,
        status: statusFilter || undefined,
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
          formatStaffApiError(error, 'Không tải được dữ liệu tra cứu đặt bàn quản trị.'),
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [actor, appliedQuery, venueFilter, statusFilter, page, reloadTick])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      setDetailError('')
      return
    }
    const controller = new AbortController()
    setDetailLoading(true)
    setDetailError('')

    getAdminReservationDetail(actor, selectedId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setDetail(res)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setDetail(null)
          setDetailError(
            formatStaffApiError(error, 'Không tải được chi tiết lịch sử kiểm toán đơn này.'),
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false)
      })

    return () => controller.abort()
  }, [actor, selectedId, reloadTick])

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setAppliedQuery(searchInput.trim())
  }

  async function runAdminRbacProbe(kind: 'partner-role' | 'unauthenticated') {
    setProbing(true)
    try {
      if (kind === 'partner-role') {
        setRbacProbe(
          await probeRbacAccess({
            endpoint: '/api/admin/reservations/support',
            role: 'partner_staff',
            userId: 'partner-001',
            partnerVenues: ['v-hcmc-001'],
          }),
        )
      } else {
        setRbacProbe(
          await probeRbacAccess({
            endpoint: '/api/admin/reservations/support',
            role: null,
          }),
        )
      }
    } finally {
      setProbing(false)
    }
  }

  const pendingCount = items.filter((r) => r.status === 'Pending confirmation').length
  const confirmedCount = items.filter((r) => r.status === 'Confirmed').length
  const terminalCount = items.filter(
    (r) => r.status !== 'Pending confirmation' && r.status !== 'Confirmed',
  ).length
  const totalPages = Math.max(1, Math.ceil(total / 15))

  return (
    <section className="staff-panel" aria-labelledby="admin-f5-heading">
      <div className="staff-header-row">
        <div>
          <h3 id="admin-f5-heading">Tra cứu & lịch sử đặt bàn toàn hệ thống</h3>
          <p className="staff-subtitle">
            Quản trị viên: <b>{adminName || 'Quản trị viên'}</b> · Chế độ tra cứu và kiểm tra lịch sử
          </p>
        </div>
        <button type="button" className="outline-button" onClick={refreshList} disabled={loading}>
          {loading ? 'Đang tải…' : 'Làm mới dữ liệu'}
        </button>
      </div>

      <div className="dashboard-stats">
        <span><b>{total}</b>Tổng đơn tìm thấy</span>
        <span><b>{pendingCount}</b>Đang chờ duyệt</span>
        <span><b>{confirmedCount}</b>Đã xác nhận</span>
        <span><b>{terminalCount}</b>Đã kết thúc / Hủy</span>
      </div>

      <AdminScopePanel
        adminId={adminId}
        onAdminIdChange={(value) => {
          setAdminId(value)
          setPage(1)
        }}
        onAdminIdCommit={() => {
          const clean = adminId.trim()
          if (clean) onAdminIdApply?.(clean)
        }}
        probing={probing}
        rbacProbe={rbacProbe}
        onRunProbe={runAdminRbacProbe}
      />

      <form className="staff-filter-bar" onSubmit={handleSearchSubmit}>
        <label className="staff-search-grow">
          <span>Tìm theo mã đơn, mã khách hàng hoặc tên khách</span>
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nhập mã đặt bàn, tên khách hàng hoặc SĐT..."
          />
        </label>

        <label>
          <span>Nhà hàng</span>
          <select
            value={venueFilter}
            onChange={(event) => {
              setVenueFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Tất cả nhà hàng</option>
            {venueOptions.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.id} — {venue.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Trạng thái</span>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {ALL_RESERVATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {getStatusMeta(status).label}
              </option>
            ))}
          </select>
        </label>

        <button type="submit" className="primary-button small">
          Tra cứu
        </button>

        {(appliedQuery || venueFilter || statusFilter) && (
          <button
            type="button"
            className="outline-button"
            onClick={() => {
              setSearchInput('')
              setAppliedQuery('')
              setVenueFilter('')
              setStatusFilter('')
              setPage(1)
            }}
          >
            Xóa lọc
          </button>
        )}
      </form>

      {errorMessage && (
        <div className="staff-alert error" role="alert">
          <span>! {errorMessage}</span>
          <button type="button" className="outline-button" onClick={refreshList}>
            Thử lại
          </button>
        </div>
      )}

      <div className="admin-audit-layout">
        <div className="admin-list-column">
          {loading ? (
            <p className="staff-empty" role="status">
              Đang tải danh sách đặt bàn toàn hệ thống…
            </p>
          ) : items.length === 0 ? (
            <div className="staff-empty">Không tìm thấy đơn đặt bàn nào phù hợp.</div>
          ) : (
            <div className="staff-card-list">
              {items.map((item) => {
                const meta = getStatusMeta(item.status)
                const active = selectedId === item.id
                return (
                  <article
                    key={item.id}
                    className={`staff-reservation-card clickable ${active ? 'selected' : ''}`}
                  >
                    <div className="staff-card-top">
                      <div>
                        <div className="staff-card-title-row">
                          <h4>
                            {item.reservation_code} · {item.venue_name || item.venue_id}
                          </h4>
                          <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
                        </div>
                        <p className="staff-meta-line">
                          Khách: <b>{item.customer_name}</b> (<code>{item.customer_id}</code>) ·{' '}
                          {formatBookingDate(item.reserved_date)} {item.reserved_time} ·{' '}
                          {item.party_size} khách
                        </p>
                      </div>
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => setSelectedId(item.id)}
                      >
                        {active ? 'Đang xem' : 'Xem nhật ký'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          {total > 15 && (
            <nav className="staff-pagination" aria-label="Phân trang tra cứu quản trị">
              <button type="button" className="outline-button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Trang trước</button>
              <span>Trang {page} / {totalPages}</span>
              <button type="button" className="outline-button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Trang sau</button>
            </nav>
          )}
        </div>

        <AdminAuditDetail
          selectedId={selectedId}
          detailLoading={detailLoading}
          detailError={detailError}
          detail={detail}
          onRetry={refreshList}
        />
      </div>
    </section>
  )
}
