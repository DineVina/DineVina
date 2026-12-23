import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import AdminAuditDetail from './AdminAuditDetail'
import AdminScopePanel from './AdminScopePanel'
import AdminPager from './AdminPager'
import {
  STAFF_RESERVATION_PAGE_SIZE,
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
}

export default function AdminReservations({
  adminName,
  initialAdminId,
  venues,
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
        pageSize: STAFF_RESERVATION_PAGE_SIZE,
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
            endpoint: '/api/partner/reservations',
            role: 'administrator',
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

  return (
    <section className="admin-support av2-support" aria-label="Tra cứu hỗ trợ">
      <AdminScopePanel
        adminId={adminId}
        onAdminIdChange={(value) => {
          setAdminId(value)
          setPage(1)
        }}
        probing={probing}
        rbacProbe={rbacProbe}
        onRunProbe={runAdminRbacProbe}
      />

      <form className="av2-panel av2-search-card" onSubmit={handleSearchSubmit} aria-label={`Tìm đặt bàn · ${adminName || 'Quản trị viên'}`}>
        <div className="av2-search-head">
          <h2>Tìm đặt bàn</h2>
          <span className="av2-chip-note">Chỉ đọc · không thay đổi trạng thái</span>
        </div>
        <div className="av2-search-row">
          <label className="av2-field av2-field-grow">
            <span>Mã đơn, mã khách hàng hoặc tên khách</span>
            <input
              type="search"
              aria-label="Tìm theo mã đơn, mã khách hàng hoặc tên khách"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Nhập mã đặt bàn, mã khách hàng hoặc tên khách..."
            />
          </label>
          <label className="av2-field">
            <span>Nhà hàng</span>
            <select
              value={venueFilter}
              onChange={(event) => {
                setVenueFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {venueOptions.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.name}
                </option>
              ))}
            </select>
          </label>
          <label className="av2-field">
            <span>Trạng thái</span>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {ALL_RESERVATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {getStatusMeta(status).label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="av2-btn av2-btn-dark">
            Tra cứu
          </button>
          {(appliedQuery || venueFilter || statusFilter) && (
            <button
              type="button"
              className="av2-btn av2-btn-ghost"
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
        </div>
      </form>

      {errorMessage && (
        <div className="staff-alert error" role="alert">
          <span>! {errorMessage}</span>
          <button type="button" className="outline-button" onClick={refreshList}>
            Thử lại
          </button>
        </div>
      )}

      <div className="av2-support-grid">
        <div className="av2-panel av2-results">
          <div className="av2-results-head">
            <h2>Kết quả ({total})</h2>
            <span>{STAFF_RESERVATION_PAGE_SIZE} mục/trang</span>
            <button type="button" className="av2-link-btn" onClick={refreshList} disabled={loading}>
              {loading ? 'Đang tải…' : 'Làm mới'}
            </button>
          </div>
          {loading ? (
            <p className="av2-empty" role="status">
              Đang tải danh sách đặt bàn toàn hệ thống…
            </p>
          ) : errorMessage && !items.length ? null : items.length === 0 ? (
            <p className="av2-empty">Không tìm thấy đơn đặt bàn nào phù hợp.</p>
          ) : (
            <div className="av2-table-wrap">
              <table className="av2-table">
                <thead><tr><th scope="col">Mã</th><th scope="col">Nhà hàng</th><th scope="col">Khách</th><th scope="col">Phục vụ</th><th scope="col">Trạng thái</th><th scope="col">Chi tiết</th></tr></thead>
                <tbody>{items.map((item) => {
                  const meta = getStatusMeta(item.status)
                  const active = selectedId === item.id
                  return (
                    <tr key={item.id} className={active ? 'selected' : ''}>
                      <th scope="row">{item.reservation_code}</th>
                      <td>{item.venue_name || item.venue_id}</td>
                      <td>{item.customer_name}</td>
                      <td>{formatBookingDate(item.reserved_date)} {item.reserved_time}<small>{item.party_size} khách</small></td>
                      <td><span className={`staff-badge ${meta.tone}`}>{meta.label}</span></td>
                      <td><button
                          type="button"
                          className="av2-link-btn av2-link-red"
                          onClick={() => setSelectedId(item.id)}
                          aria-label={`Xem nhật ký ${item.reservation_code}`}
                          aria-pressed={active}
                        >
                          {active ? 'Đang xem' : 'Xem nhật ký'}
                        </button></td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          )}

          <AdminPager label="Phân trang tra cứu quản trị" page={page} pageSize={STAFF_RESERVATION_PAGE_SIZE} total={total} onPage={setPage} />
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
