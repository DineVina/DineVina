import { getPromotionAuditActionLabel, getPromotionStatusMeta } from '@dinevina/shared'
import type { StaffPromotion } from '@dinevina/shared'

export default function PartnerPromotionCard({
  promo,
  saving,
  confirmWithdrawId,
  onEdit,
  onSubmitReview,
  onRequestWithdraw,
  onConfirmWithdraw,
  onCancelWithdraw,
  selected = false,
  onSelect,
}: {
  promo: StaffPromotion
  selected?: boolean
  onSelect?: (promo: StaffPromotion) => void
  saving: boolean
  confirmWithdrawId: string | null
  onEdit: (promo: StaffPromotion) => void
  onSubmitReview: (promo: StaffPromotion) => void
  onRequestWithdraw: (id: string) => void
  onConfirmWithdraw: (promo: StaffPromotion) => void
  onCancelWithdraw: () => void
}) {
  const rev = promo.latest_revision
  const meta = getPromotionStatusMeta(promo.lifecycle_status)
  const isTerminal = promo.lifecycle_status === 'withdrawn' || promo.lifecycle_status === 'suspended'

  return (
    <article className={`promo-staff-card pv2-list-row${selected ? ' is-selected' : ''}`}>
      <span className="pv2-row-thumb" aria-hidden="true">%</span>
      <div className="staff-card-top">
        <div>
          <div className="staff-card-title-row">
            <h4>
              <button type="button" className="pv2-row-select" aria-pressed={selected} onClick={() => onSelect?.(promo)}>
                {rev.title}
              </button>
            </h4>
            <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
            {rev.discount_label && <span className="promo-discount-pill">{rev.discount_label}</span>}
            {promo.is_public_active && <span className="status-chip confirmed">Đang hiển thị công khai</span>}
          </div>
          <p className="staff-meta-line">
            Phiên bản #{rev.revision_number} · Hiệu lực: <b>{rev.starts_at_vn}</b> → <b>{rev.ends_at_vn}</b> (Asia/Ho_Chi_Minh)
          </p>
        </div>
        <div className="record-actions">
          {!isTerminal && (
            <button type="button" className="outline-button" disabled={saving} onClick={() => onEdit(promo)}>
              Sửa
            </button>
          )}
          {rev.status === 'draft' && !isTerminal && (
            <button type="button" className="primary-button small" disabled={saving} onClick={() => onSubmitReview(promo)}>
              Gửi duyệt
            </button>
          )}
          {!isTerminal && (
            confirmWithdrawId === promo.id ? (
              <>
                <button type="button" className="primary-button small" disabled={saving} onClick={() => onConfirmWithdraw(promo)}>
                  Xác nhận rút
                </button>
                <button type="button" className="outline-button" disabled={saving} onClick={onCancelWithdraw}>
                  Hủy
                </button>
              </>
            ) : (
              <button type="button" className="outline-button" disabled={saving} onClick={() => onRequestWithdraw(promo.id)}>
                Rút ưu đãi
              </button>
            )
          )}
        </div>
      </div>

      {rev.description && <p className="live-promo-desc">{rev.description}</p>}
      {rev.conditions && <p className="live-promo-conditions"><b>Điều kiện:</b> {rev.conditions}</p>}

      {rev.status === 'rejected' && rev.decision_reason && (
        <div className="promo-reason-alert" role="note">
          <b>Lý do từ chối từ quản trị viên:</b> {rev.decision_reason}
        </div>
      )}

      {promo.has_published_version && promo.published_revision && promo.published_revision.id !== rev.id && (
        <div className="promo-live-note">
          <b>Bản đang hiển thị cho khách (Phiên bản #{promo.published_revision.revision_number}):</b> {promo.published_revision.title}
        </div>
      )}

      {promo.audits.length > 0 && (
        <details className="promo-audit-summary">
          <summary>Nhật ký kiểm duyệt ({promo.audits.length})</summary>
          <ul className="promo-audit-list">
            {promo.audits.map((audit) => (
              <li key={audit.id}>
                Phiên bản #{audit.revision_number} · <b>{getPromotionAuditActionLabel(audit.action)}</b>
                {audit.reason ? ` — ${audit.reason}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  )
}
