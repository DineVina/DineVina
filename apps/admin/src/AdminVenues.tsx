import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  HCMC_DISTRICT_OPTIONS,
  approveAdminVenue,
  fetchAdminVenueDetail,
  fetchAdminVenues,
  formatStaffApiError,
  getVenueStatusMeta,
  returnAdminVenue,
  suspendAdminVenue,
} from '@dinevina/shared'
import type { AdminActor, StaffVenueItem } from '@dinevina/shared'
import AdminVenueDetail from './AdminVenueDetail'
import AdminPager from './AdminPager'
import { AdminBackBar, AdminStatusTabs, RowChevron } from './AdminListParts'

const STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ duyệt',
  returned: 'Cần sửa',
  approved: 'Đã duyệt',
  draft: 'Bản nháp',
  suspended: 'Tạm ngưng',
  rejected: 'Từ chối',
  all: 'Tất cả',
}

export default function AdminVenues({ adminId }: { adminId: string }) {
  const actor: AdminActor = useMemo(() => ({ userId: adminId }), [adminId])
  const [statusFilter, setStatusFilter] = useState('pending')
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
  const [openVenue, setOpenVenue] = useState<StaffVenueItem | null>(null)
  const [actionMode, setActionMode] = useState<'return' | 'suspend' | null>(null)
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

  function resetAction() {
    setActionMode(null)
    setReasonInput('')
  }

  function changeFilter(apply: () => void) {
    apply()
    setPage(1)
    resetAction()
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    changeFilter(() => setAppliedQuery(searchInput.trim()))
  }

  async function openDetail(venue: StaffVenueItem) {
    setOpenVenue(venue)
    resetAction()
    setError('')
    setNotice('')
    window.scrollTo({ top: 0 })
    try {
      const fresh = await fetchAdminVenueDetail(actor, venue.id)
      setOpenVenue((current) => (current?.id === fresh.id ? fresh : current))
    } catch {
      // Giữ dữ liệu đã tải nếu làm mới chi tiết lỗi tạm thời
    }
  }

  function closeDetail() {
    setOpenVenue(null)
    resetAction()
    setNotice('')
    setError('')
  }

  async function runAction(work: () => Promise<StaffVenueItem>, success: string, failure: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await work()
      setOpenVenue(updated)
      setNotice(success)
      resetAction()
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, failure))
    } finally {
      setSaving(false)
    }
  }

  function handleApprove(venue: StaffVenueItem) {
    void runAction(
      () => approveAdminVenue(actor, venue.id, {
        revision_id: venue.latest_revision.id,
        expected_revision: venue.latest_revision.revision_number,
        note: 'Hồ sơ đầy đủ, đủ điều kiện công khai.',
      }),
      `Đã duyệt và công khai nhà hàng "${venue.latest_revision.name}" cho khách tìm kiếm.`,
      'Không duyệt được hồ sơ nhà hàng.',
    )
  }

  function handleConfirmAction(venue: StaffVenueItem) {
    const cleanReason = reasonInput.trim()
    if (!cleanReason) {
      setError('Vui lòng nhập lý do trước khi xác nhận.')
      return
    }
    if (actionMode === 'return') {
      void runAction(
        () => returnAdminVenue(actor, venue.id, {
          revision_id: venue.latest_revision.id,
          expected_revision: venue.latest_revision.revision_number,
          reason: cleanReason,
        }),
        `Đã trả sửa hồ sơ "${venue.latest_revision.name}" kèm lý do cho đối tác.`,
        'Không thực hiện được thao tác kiểm duyệt.',
      )
    } else {
      void runAction(
        () => suspendAdminVenue(actor, venue.id, cleanReason),
        `Đã tạm ngưng hiển thị nhà hàng "${venue.latest_revision.name}".`,
        'Không thực hiện được thao tác kiểm duyệt.',
      )
    }
  }

  const messages = (
    <>
      {error && (
        <div className="staff-alert error" role="alert">
          <span>! {error}</span>
          <button type="button" className="outline-button" onClick={refresh}>Thử lại</button>
        </div>
      )}
      {notice && <div className="workspace-message" role="status">{notice}</div>}
    </>
  )

  if (openVenue) {
    const index = items.findIndex((item) => item.id === openVenue.id)
    const prev = index > 0 ? items[index - 1] : null
    const next = index >= 0 ? items[index + 1] ?? null : items[0] ?? null
    return (
      <div className="av2-stack">
        <AdminBackBar
          crumb={STATUS_LABELS[statusFilter] ?? 'Danh sách'}
          title={openVenue.latest_revision.name}
          position={index >= 0 ? `Hồ sơ ${(page - 1) * pageSize + index + 1} / ${total}` : 'Đã rời danh sách đang lọc'}
          onBack={closeDetail}
          onPrev={prev ? () => void openDetail(prev) : undefined}
          onNext={next ? () => void openDetail(next) : undefined}
        />
        {messages}
        <AdminVenueDetail
          venue={openVenue}
          saving={saving}
          actionMode={actionMode}
          reasonInput={reasonInput}
          onApprove={() => handleApprove(openVenue)}
          onStartAction={(type) => { setActionMode(type); setReasonInput(''); setError('') }}
          onReasonChange={setReasonInput}
          onConfirmAction={() => handleConfirmAction(openVenue)}
          onCancelAction={resetAction}
        />
      </div>
    )
  }

  const timeLabel = statusFilter === 'approved' ? 'Duyệt lúc' : 'Gửi lúc'

  return (
    <div className="av2-stack" aria-busy={loading}>
      <AdminStatusTabs
        label="Lọc hồ sơ theo trạng thái"
        value={statusFilter}
        onChange={(value) => changeFilter(() => setStatusFilter(value))}
        tabs={[
          { value: 'pending', label: 'Chờ duyệt', count: counts.pending },
          { value: 'returned', label: 'Cần sửa', count: counts.returned },
          { value: 'approved', label: 'Đã duyệt', count: counts.approved },
          { value: 'draft', label: 'Bản nháp', count: counts.draft },
          { value: 'suspended', label: 'Tạm ngưng' },
          { value: 'rejected', label: 'Từ chối' },
          { value: 'all', label: 'Tất cả' },
        ]}
      />

      <form className="av2-panel av2-filterbar" onSubmit={handleSearchSubmit}>
        <label className="av2-field av2-field-grow">
          <span>Tìm kiếm</span>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tên nhà hàng, địa chỉ, loại ẩm thực hoặc mã đối tác..."
          />
        </label>
        <label className="av2-field">
          <span>Quận</span>
          <select value={districtFilter} onChange={(e) => changeFilter(() => setDistrictFilter(e.target.value))}>
            <option value="">Tất cả quận</option>
            {HCMC_DISTRICT_OPTIONS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="av2-btn av2-btn-dark">Tìm</button>
      </form>

      {messages}

      <section className="av2-panel av2-list" aria-labelledby="admin-venues-list">
        <div className="av2-results-head">
          <h2 id="admin-venues-list">{STATUS_LABELS[statusFilter] === 'Chờ duyệt' ? 'Hàng chờ duyệt' : `Hồ sơ · ${STATUS_LABELS[statusFilter]}`} ({total})</h2>
          <button type="button" className="av2-link-btn" onClick={refresh} disabled={loading || saving}>Làm mới</button>
        </div>
        {loading ? (
          <p className="av2-empty" role="status">Đang tải danh sách hồ sơ nhà hàng…</p>
        ) : error && !items.length ? null : items.length === 0 ? (
          <div className="av2-empty-state">
            <p className="av2-empty-title">
              {statusFilter === 'pending' ? 'Hàng chờ onboarding đang trống' : 'Không có hồ sơ nào phù hợp bộ lọc'}
            </p>
            <p>{statusFilter === 'pending' ? 'Không có hồ sơ nào ở trạng thái Chờ duyệt.' : 'Thử đổi trạng thái, quận hoặc từ khóa tìm kiếm.'}</p>
            {statusFilter === 'pending' && (
              <button type="button" className="av2-btn av2-btn-ghost" onClick={() => changeFilter(() => setStatusFilter('approved'))}>
                Xem nhà hàng đã đăng
              </button>
            )}
          </div>
        ) : (
          <div className="av2-table-wrap">
            <table className="av2-table av2-table-click">
              <thead>
                <tr>
                  <th scope="col">Nhà hàng</th>
                  <th scope="col">Quận / địa chỉ</th>
                  <th scope="col" className="av2-col-opt">Chủ sở hữu</th>
                  <th scope="col">{timeLabel}</th>
                  <th scope="col" className="av2-col-opt">Phiên bản</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col"><span className="av2-sr-only">Mở</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((venue) => {
                  const rev = venue.latest_revision
                  const meta = getVenueStatusMeta(venue.lifecycle_status)
                  const time = statusFilter === 'approved' ? rev.reviewed_at_vn : rev.submitted_at_vn
                  return (
                    <tr key={venue.id}>
                      <th scope="row">
                        <button type="button" className="av2-row-link" onClick={() => void openDetail(venue)}>
                          <b>{rev.name}</b>
                          <small>{venue.id}</small>
                        </button>
                      </th>
                      <td>{[rev.district, rev.address].filter(Boolean).join(' · ') || 'Chưa nhập'}</td>
                      <td className="av2-col-opt">{venue.owner_user_id}</td>
                      <td>{time || '—'}</td>
                      <td className="av2-col-opt">#{rev.revision_number}</td>
                      <td>
                        <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
                        {venue.is_public && <small>Hiển thị công khai</small>}
                      </td>
                      <td><RowChevron /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <AdminPager label="Phân trang duyệt nhà hàng" page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </section>
      <p className="av2-hint">Bấm vào một dòng để mở hồ sơ chi tiết. Duyệt, trả sửa và tạm ngưng thực hiện trong màn chi tiết.</p>
    </div>
  )
}
