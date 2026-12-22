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

export default function AdminPromotions({
  adminName,
  adminId,
  venues,
}: {
  adminName: string
  adminId: string
  venues: StaffVenueOption[]
}) {
  const actor: AdminActor = useMemo(() => ({ userId: adminId }), [adminId])
  const [statusFilter, setStatusFilter] = useState('all')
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
  const [actionMode, setActionMode] = useState<{ id: string; type: 'reject' | 'suspend' } | null>(null)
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

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPage(1)
    setActionMode(null)
    setAppliedQuery(searchInput.trim())
  }

  async function handleApprove(promo: StaffPromotion) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await approveAdminPromotion(actor, promo.id, {
        revision_id: promo.latest_revision.id,
        expected_revision: promo.latest_revision.revision_number,
        note: 'Đạt tiêu chuẩn hiển thị.',
      })
      setNotice(`Đã duyệt khuyến mãi "${promo.latest_revision.title}".`)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không duyệt được khuyến mãi.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleReasonSubmit(promo: StaffPromotion) {
    const cleanReason = reasonInput.trim()
    if (!cleanReason) {
      setError('Vui lòng nhập lý do trước khi xác nhận.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (actionMode?.type === 'reject') {
        await rejectAdminPromotion(actor, promo.id, {
          revision_id: promo.latest_revision.id,
          expected_revision: promo.latest_revision.revision_number,
          reason: cleanReason,
        })
        setNotice(`Đã từ chối khuyến mãi "${promo.latest_revision.title}".`)
      } else {
        await suspendAdminPromotion(actor, promo.id, cleanReason)
        setNotice(`Đã tạm ngưng khuyến mãi "${promo.latest_revision.title}".`)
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
    <section className="staff-panel" aria-labelledby="admin-f8-heading">
      <div className="staff-header-row">
        <div>
          <h3 id="admin-f8-heading">Duyệt khuyến mãi & nội dung đối tác</h3>
          <p className="staff-subtitle">
            Quản trị viên: <b>{adminName}</b> · Duyệt, từ chối kèm lý do bắt buộc hoặc tạm ngưng ưu đãi vi phạm.
          </p>
        </div>
        <button type="button" className="outline-button" onClick={refresh} disabled={loading || saving}>
          Làm mới
        </button>
      </div>

      <div className="dashboard-stats">
        <span><b>{pendingCount}</b>Đang chờ duyệt</span>
        <span><b>{total}</b>Khớp bộ lọc hiện tại</span>
      </div>

      <form className="staff-filter-bar" onSubmit={handleSearchSubmit}>
        <label className="staff-search-grow">
          <span>Tìm theo tiêu đề, điều kiện hoặc tên nhà hàng</span>
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Nhập từ khóa khuyến mãi..."
          />
        </label>
        <label>
          <span>Trạng thái</span>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); setActionMode(null) }}>
            <option value="all">Tất cả</option>
            <option value="pending">Chờ duyệt ({pendingCount})</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Bị từ chối</option>
            <option value="suspended">Tạm ngưng</option>
            <option value="draft">Bản nháp</option>
            <option value="withdrawn">Đã rút</option>
          </select>
        </label>
        <label>
          <span>Nhà hàng</span>
          <select value={venueFilter} onChange={(e) => { setVenueFilter(e.target.value); setPage(1); setActionMode(null) }}>
            <option value="">Tất cả nhà hàng</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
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
        <p className="staff-empty" role="status">Đang tải danh sách kiểm duyệt khuyến mãi…</p>
      ) : items.length === 0 ? (
        <div className="staff-empty">Không có khuyến mãi nào phù hợp bộ lọc.</div>
      ) : (
        <div className="promo-card-stack">
          {items.map((promo) => {
            const rev = promo.latest_revision
            const meta = getPromotionStatusMeta(promo.lifecycle_status)
            const isRejecting = actionMode?.id === promo.id && actionMode.type === 'reject'
            const isSuspending = actionMode?.id === promo.id && actionMode.type === 'suspend'
            return (
              <article className="promo-staff-card" key={promo.id}>
                <div className="staff-card-top">
                  <div>
                    <div className="staff-card-title-row">
                      <h4>{rev.title}</h4>
                      <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
                      {rev.discount_label && <span className="promo-discount-pill">{rev.discount_label}</span>}
                      {promo.is_public_active && <span className="status-chip confirmed">Đang công khai</span>}
                    </div>
                    <p className="staff-meta-line">
                      Nhà hàng: <b>{promo.venue_name}</b> ({promo.venue_status}) · Phiên bản #{rev.revision_number} ·{' '}
                      Hiệu lực: <b>{rev.starts_at_vn}</b> → <b>{rev.ends_at_vn}</b>
                    </p>
                  </div>

                  <div className="record-actions">
                    {rev.status === 'pending' && (
                      <>
                        <button type="button" className="primary-button small" disabled={saving} onClick={() => void handleApprove(promo)}>
                          Duyệt
                        </button>
                        <button
                          type="button"
                          className="outline-button"
                          disabled={saving}
                          onClick={() => { setActionMode({ id: promo.id, type: 'reject' }); setReasonInput('') }}
                        >
                          Từ chối
                        </button>
                      </>
                    )}
                    {promo.lifecycle_status !== 'suspended' && promo.lifecycle_status !== 'withdrawn' && (
                      <button
                        type="button"
                        className="outline-button"
                        disabled={saving}
                        onClick={() => { setActionMode({ id: promo.id, type: 'suspend' }); setReasonInput('') }}
                      >
                        Tạm ngưng
                      </button>
                    )}
                  </div>
                </div>

                {rev.description && <p className="live-promo-desc">{rev.description}</p>}
                {rev.conditions && <p className="live-promo-conditions"><b>Điều kiện áp dụng:</b> {rev.conditions}</p>}
                {rev.decision_reason && (
                  <p className="staff-meta-line"><b>Ghi chú/Lý do gần nhất:</b> {rev.decision_reason}</p>
                )}

                {promo.has_published_version && promo.published_revision && promo.published_revision.id !== rev.id && (
                  <div className="promo-live-note">
                    <b>Đang có bản đã duyệt trước đó (Rev #{promo.published_revision.revision_number}):</b> {promo.published_revision.title}
                  </div>
                )}

                {(isRejecting || isSuspending) && (
                  <div className="promo-inline-action">
                    <input
                      aria-label={isRejecting ? 'Lý do từ chối' : 'Lý do tạm ngưng'}
                      value={reasonInput}
                      onChange={(e) => setReasonInput(e.target.value)}
                      placeholder={isRejecting ? 'Nhập lý do từ chối bắt buộc...' : 'Nhập lý do tạm ngưng bắt buộc...'}
                    />
                    <button type="button" className="primary-button small" disabled={saving} onClick={() => void handleReasonSubmit(promo)}>
                      {isRejecting ? 'Xác nhận từ chối' : 'Xác nhận tạm ngưng'}
                    </button>
                    <button type="button" className="outline-button" disabled={saving} onClick={() => { setActionMode(null); setReasonInput('') }}>
                      Hủy
                    </button>
                  </div>
                )}

                {promo.audits.length > 0 && (
                  <details className="promo-audit-summary">
                    <summary>Lịch sử kiểm duyệt ({promo.audits.length})</summary>
                    <ul className="promo-audit-list">
                      {promo.audits.map((audit) => (
                        <li key={audit.id}>
                          Rev #{audit.revision_number} · <b>{audit.action}</b> ({audit.to_status}) bởi {audit.actor_id}
                          {audit.reason ? ` — ${audit.reason}` : ''}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            )
          })}
        </div>
      )}

      {total > pageSize && (
        <nav className="staff-pagination" aria-label="Phân trang duyệt khuyến mãi">
          <button type="button" className="outline-button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Trang trước</button>
          <span>Trang {page} / {Math.max(1, Math.ceil(total / pageSize))}</span>
          <button type="button" className="outline-button" disabled={page * pageSize >= total} onClick={() => setPage((p) => p + 1)}>Trang sau</button>
        </nav>
      )}
    </section>
  )
}
