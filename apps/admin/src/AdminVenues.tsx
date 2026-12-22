import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  HCMC_DISTRICT_OPTIONS,
  approveAdminVenue,
  fetchAdminVenueDetail,
  fetchAdminVenues,
  formatStaffApiError,
  returnAdminVenue,
  suspendAdminVenue,
} from '@dinevina/shared'
import type { AdminActor, StaffVenueItem } from '@dinevina/shared'
import AdminVenueCard from './AdminVenueCard'

export default function AdminVenues({
  adminName,
  adminId,
}: {
  adminName: string
  adminId: string
}) {
  const actor: AdminActor = useMemo(() => ({ userId: adminId }), [adminId])
  const [statusFilter, setStatusFilter] = useState('all')
  const [districtFilter, setDistrictFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<StaffVenueItem[]>([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState({ pending: 0, returned: 0, approved: 0, draft: 0 })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [expandedIds, setExpandedIds] = useState<string[]>([])
  const [actionMode, setActionMode] = useState<{ id: string; type: 'return' | 'suspend' } | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const pageSize = DEFAULT_PAGE_SIZE

  const refresh = useCallback(() => setReloadTick((v) => v + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchAdminVenues(
      actor,
      {
        status: statusFilter,
        district: districtFilter || undefined,
        q: appliedQuery || undefined,
        page,
        pageSize,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return
        setItems(res.items)
        setTotal(res.total)
        setCounts({
          pending: res.pending_count,
          returned: res.returned_count,
          approved: res.approved_count,
          draft: res.draft_count,
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setItems([])
        setError(formatStaffApiError(err, 'Không tải được hàng chờ duyệt hồ sơ nhà hàng.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [actor, statusFilter, districtFilter, appliedQuery, page, reloadTick])

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setActionMode(null)
    setAppliedQuery(searchInput.trim())
  }

  async function handleToggleDetail(venue: StaffVenueItem) {
    if (expandedIds.includes(venue.id)) {
      setExpandedIds((prev) => prev.filter((id) => id !== venue.id))
      return
    }
    try {
      const fresh = await fetchAdminVenueDetail(actor, venue.id)
      setItems((prev) => prev.map((item) => (item.id === fresh.id ? fresh : item)))
    } catch {
      // Fall back to already loaded item if detail refresh fails transiently
    }
    setExpandedIds((prev) => [...prev, venue.id])
  }

  async function handleApprove(venue: StaffVenueItem) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await approveAdminVenue(actor, venue.id, {
        revision_id: venue.latest_revision.id,
        expected_revision: venue.latest_revision.revision_number,
        note: 'Hồ sơ đầy đủ, đủ điều kiện công khai.',
      })
      setNotice(`Đã duyệt và công khai nhà hàng "${venue.latest_revision.name}" trên F3.`)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không duyệt được hồ sơ nhà hàng.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmAction(venue: StaffVenueItem) {
    const cleanReason = reasonInput.trim()
    if (!cleanReason) {
      setError('Vui lòng nhập lý do trước khi xác nhận.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (actionMode?.type === 'return') {
        await returnAdminVenue(actor, venue.id, {
          revision_id: venue.latest_revision.id,
          expected_revision: venue.latest_revision.revision_number,
          reason: cleanReason,
        })
        setNotice(`Đã trả sửa hồ sơ "${venue.latest_revision.name}" kèm lý do cho đối tác.`)
      } else {
        await suspendAdminVenue(actor, venue.id, cleanReason)
        setNotice(`Đã tạm ngưng hiển thị nhà hàng "${venue.latest_revision.name}".`)
      }
      setActionMode(null)
      setReasonInput('')
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không thực hiện được thao tác kiểm duyệt.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="staff-panel" aria-labelledby="admin-f2-heading">
      <div className="staff-header-row">
        <div>
          <h3 id="admin-f2-heading">Duyệt hồ sơ nhà hàng (F2)</h3>
          <p className="staff-subtitle">
            Quản trị viên: <b>{adminName}</b> · Xem chi tiết hồ sơ đối tác gửi, duyệt công khai lên F3 hoặc trả sửa kèm lý do bắt buộc.
          </p>
        </div>
        <button type="button" className="outline-button" onClick={refresh} disabled={loading || saving}>
          Làm mới
        </button>
      </div>

      <div className="dashboard-stats">
        <span><b>{counts.pending}</b>Chờ duyệt</span>
        <span><b>{counts.returned}</b>Cần sửa</span>
        <span><b>{counts.approved}</b>Đã duyệt</span>
        <span><b>{total}</b>Khớp bộ lọc</span>
      </div>

      <form className="staff-filter-bar" onSubmit={handleSearchSubmit}>
        <label className="staff-search-grow">
          <span>Tìm theo tên, địa chỉ, loại ẩm thực hoặc mã đối tác</span>
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Nhập tên nhà hàng hoặc địa chỉ..."
          />
        </label>
        <label>
          <span>Trạng thái</span>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); setActionMode(null) }}>
            <option value="all">Tất cả</option>
            <option value="pending">Chờ duyệt ({counts.pending})</option>
            <option value="returned">Cần sửa ({counts.returned})</option>
            <option value="approved">Đã duyệt ({counts.approved})</option>
            <option value="draft">Bản nháp ({counts.draft})</option>
            <option value="suspended">Tạm ngưng</option>
            <option value="rejected">Từ chối</option>
          </select>
        </label>
        <label>
          <span>Quận</span>
          <select value={districtFilter} onChange={(e) => { setDistrictFilter(e.target.value); setPage(1); setActionMode(null) }}>
            <option value="">Tất cả quận</option>
            {HCMC_DISTRICT_OPTIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="primary-button small">Lọc</button>
      </form>

      {error && (
        <div className="staff-alert error" role="alert">
          <span>! {error}</span>
          <button type="button" className="outline-button" onClick={refresh}>Thử lại</button>
        </div>
      )}
      {notice && <div className="workspace-message" role="status">{notice}</div>}

      {loading ? (
        <p className="staff-empty" role="status">Đang tải hàng chờ duyệt hồ sơ nhà hàng…</p>
      ) : items.length === 0 ? (
        <div className="staff-empty">Không có hồ sơ nhà hàng nào phù hợp bộ lọc.</div>
      ) : (
        <div className="promo-card-stack">
          {items.map((venue) => (
            <AdminVenueCard
              key={venue.id}
              venue={venue}
              saving={saving}
              expanded={expandedIds.includes(venue.id)}
              actionMode={actionMode}
              reasonInput={reasonInput}
              onToggleDetail={(target) => void handleToggleDetail(target)}
              onApprove={(target) => void handleApprove(target)}
              onStartAction={(id, type) => {
                setActionMode({ id, type })
                setReasonInput('')
                setError('')
              }}
              onReasonChange={setReasonInput}
              onConfirmAction={(target) => void handleConfirmAction(target)}
              onCancelAction={() => {
                setActionMode(null)
                setReasonInput('')
              }}
            />
          ))}
        </div>
      )}

      {total > pageSize && (
        <nav className="staff-pagination" aria-label="Phân trang duyệt nhà hàng">
          <button type="button" className="outline-button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Trang trước</button>
          <span>Trang {page} / {Math.max(1, Math.ceil(total / pageSize))}</span>
          <button type="button" className="outline-button" disabled={page * pageSize >= total} onClick={() => setPage((p) => p + 1)}>Trang sau</button>
        </nav>
      )}
    </section>
  )
}
