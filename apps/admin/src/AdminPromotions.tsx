import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  DEFAULT_PAGE_SIZE,
  approveAdminPromotion,
  fetchAdminPromotions,
  formatStaffApiError,
  getPromotionStatusMeta,
  rejectAdminPromotion,
  suspendAdminPromotion,
} from '@dinevina/shared'
import type { AdminActor, StaffPromotion, StaffVenueOption } from '@dinevina/shared'
import AdminPromotionDetail from './AdminPromotionDetail'
import AdminPager from './AdminPager'
import { AdminBackBar, AdminStatusTabs, RowChevron } from './AdminListParts'

const STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
  suspended: 'Tạm ngưng',
  withdrawn: 'Đã rút',
  draft: 'Bản nháp',
  all: 'Tất cả',
}

export default function AdminPromotions({
  adminId,
  venues,
}: {
  adminId: string
  venues: StaffVenueOption[]
}) {
  const actor: AdminActor = useMemo(() => ({ userId: adminId }), [adminId])
  const [statusFilter, setStatusFilter] = useState('pending')
  const [venueFilter, setVenueFilter] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<StaffPromotion[]>([])
  const [total, setTotal] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openPromo, setOpenPromo] = useState<StaffPromotion | null>(null)
  const [actionMode, setActionMode] = useState<'reject' | 'suspend' | null>(null)
  const [reasonInput, setReasonInput] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const pageSize = DEFAULT_PAGE_SIZE

  const refresh = useCallback(() => setReloadTick((v) => v + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchAdminPromotions(
      actor,
      {
        status: statusFilter,
        venueId: venueFilter || undefined,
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
        setPendingCount(res.pending_count)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setItems([])
        setError(formatStaffApiError(err, 'Không tải được hàng chờ duyệt khuyến mãi.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [actor, statusFilter, venueFilter, appliedQuery, page, reloadTick])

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

  function openDetail(promo: StaffPromotion) {
    setOpenPromo(promo)
    resetAction()
    setError('')
    setNotice('')
    window.scrollTo({ top: 0 })
  }

  function closeDetail() {
    setOpenPromo(null)
    resetAction()
    setNotice('')
    setError('')
  }

  async function runAction(work: () => Promise<StaffPromotion>, success: string, failure: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await work()
      setOpenPromo(updated)
      setNotice(success)
      resetAction()
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, failure))
    } finally {
      setSaving(false)
    }
  }

  function handleApprove(promo: StaffPromotion) {
    void runAction(
      () => approveAdminPromotion(actor, promo.id, {
        revision_id: promo.latest_revision.id,
        expected_revision: promo.latest_revision.revision_number,
        note: 'Đạt tiêu chuẩn hiển thị.',
      }),
      `Đã duyệt khuyến mãi "${promo.latest_revision.title}".`,
      'Không duyệt được khuyến mãi.',
    )
  }

  function handleReasonSubmit(promo: StaffPromotion) {
    const cleanReason = reasonInput.trim()
    if (!cleanReason) {
      setError('Vui lòng nhập lý do trước khi xác nhận.')
      return
    }
    if (actionMode === 'reject') {
      void runAction(
        () => rejectAdminPromotion(actor, promo.id, {
          revision_id: promo.latest_revision.id,
          expected_revision: promo.latest_revision.revision_number,
          reason: cleanReason,
        }),
        `Đã từ chối khuyến mãi "${promo.latest_revision.title}".`,
        'Không thực hiện được thao tác kiểm duyệt.',
      )
    } else {
      void runAction(
        () => suspendAdminPromotion(actor, promo.id, cleanReason),
        `Đã tạm ngưng khuyến mãi "${promo.latest_revision.title}".`,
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

  if (openPromo) {
    const index = items.findIndex((item) => item.id === openPromo.id)
    const prev = index > 0 ? items[index - 1] : null
    const next = index >= 0 ? items[index + 1] ?? null : items[0] ?? null
    return (
      <div className="av2-stack">
        <AdminBackBar
          crumb={STATUS_LABELS[statusFilter] ?? 'Danh sách'}
          title={openPromo.latest_revision.title}
          position={index >= 0 ? `Ưu đãi ${(page - 1) * pageSize + index + 1} / ${total}` : 'Đã rời danh sách đang lọc'}
          onBack={closeDetail}
          onPrev={prev ? () => openDetail(prev) : undefined}
          onNext={next ? () => openDetail(next) : undefined}
        />
        {messages}
        <AdminPromotionDetail
          promo={openPromo}
          saving={saving}
          actionMode={actionMode}
          reasonInput={reasonInput}
          onApprove={() => handleApprove(openPromo)}
          onStartAction={(type) => { setActionMode(type); setReasonInput(''); setError('') }}
          onReasonChange={setReasonInput}
          onConfirmAction={() => handleReasonSubmit(openPromo)}
          onCancelAction={resetAction}
        />
      </div>
    )
  }

  return (
    <div className="av2-stack" aria-busy={loading}>
      <AdminStatusTabs
        label="Lọc khuyến mãi theo trạng thái"
        value={statusFilter}
        onChange={(value) => changeFilter(() => setStatusFilter(value))}
        tabs={[
          { value: 'pending', label: 'Chờ duyệt', count: pendingCount },
          { value: 'approved', label: 'Đã duyệt' },
          { value: 'rejected', label: 'Bị từ chối' },
          { value: 'suspended', label: 'Tạm ngưng' },
          { value: 'withdrawn', label: 'Đã rút' },
          { value: 'draft', label: 'Bản nháp' },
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
            placeholder="Tiêu đề, điều kiện hoặc tên nhà hàng..."
          />
        </label>
        <label className="av2-field">
          <span>Nhà hàng</span>
          <select value={venueFilter} onChange={(e) => changeFilter(() => setVenueFilter(e.target.value))}>
            <option value="">Tất cả nhà hàng</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="av2-btn av2-btn-dark">Tìm</button>
      </form>

      {messages}

      <section className="av2-panel av2-list" aria-labelledby="admin-promos-list">
        <div className="av2-results-head">
          <h2 id="admin-promos-list">{statusFilter === 'pending' ? 'Hàng chờ kiểm duyệt' : `Khuyến mãi · ${STATUS_LABELS[statusFilter]}`} ({total})</h2>
          <button type="button" className="av2-link-btn" onClick={refresh} disabled={loading || saving}>Làm mới</button>
        </div>
        {loading ? (
          <p className="av2-empty" role="status">Đang tải danh sách kiểm duyệt khuyến mãi…</p>
        ) : error && !items.length ? null : items.length === 0 ? (
          <div className="av2-empty-state">
            <p className="av2-empty-title">
              {statusFilter === 'pending' ? 'Không có nội dung chờ kiểm duyệt' : 'Không có khuyến mãi nào phù hợp bộ lọc'}
            </p>
            <p>{statusFilter === 'pending' ? 'Mọi ưu đãi và bài viết đã được xử lý.' : 'Thử đổi trạng thái, nhà hàng hoặc từ khóa tìm kiếm.'}</p>
          </div>
        ) : (
          <div className="av2-table-wrap">
            <table className="av2-table av2-table-click">
              <thead>
                <tr>
                  <th scope="col">Ưu đãi</th>
                  <th scope="col">Nhà hàng</th>
                  <th scope="col" className="av2-col-opt">Loại</th>
                  <th scope="col">Hiệu lực</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col"><span className="av2-sr-only">Mở</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((promo) => {
                  const rev = promo.latest_revision
                  const meta = getPromotionStatusMeta(promo.lifecycle_status)
                  return (
                    <tr key={promo.id}>
                      <th scope="row">
                        <button type="button" className="av2-row-link" onClick={() => openDetail(promo)}>
                          <b>{rev.title}</b>
                          <small>{promo.id}{rev.discount_label ? ` · ${rev.discount_label}` : ''}</small>
                        </button>
                      </th>
                      <td>{promo.venue_name}</td>
                      <td className="av2-col-opt">{promo.kind === 'editorial_content' ? 'Bài viết' : 'Ưu đãi'}</td>
                      <td>{rev.starts_at_vn} – {rev.ends_at_vn}</td>
                      <td>
                        <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
                        {promo.is_public_active && <small>Đang công khai</small>}
                      </td>
                      <td><RowChevron /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <AdminPager label="Phân trang duyệt khuyến mãi" page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </section>
      <p className="av2-hint">Bấm vào một dòng để mở ưu đãi chi tiết. Duyệt, từ chối và tạm ngưng thực hiện trong màn chi tiết.</p>
    </div>
  )
}
