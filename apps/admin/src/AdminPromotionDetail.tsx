import { getPromotionAuditActionLabel, getPromotionStatusMeta, getVenueStatusMeta } from '@dinevina/shared'
import type { StaffPromotion } from '@dinevina/shared'
import AdminReasonForm from './AdminReasonForm'

export default function AdminPromotionDetail({
  promo,
  saving,
  actionMode,
  reasonInput,
  onApprove,
  onStartAction,
  onReasonChange,
  onConfirmAction,
  onCancelAction,
}: {
  promo: StaffPromotion
  saving: boolean
  actionMode: 'reject' | 'suspend' | null
  reasonInput: string
  onApprove: () => void
  onStartAction: (type: 'reject' | 'suspend') => void
  onReasonChange: (value: string) => void
  onConfirmAction: () => void
  onCancelAction: () => void
}) {
  const rev = promo.latest_revision
  const meta = getPromotionStatusMeta(promo.lifecycle_status)
  const canSuspend = promo.lifecycle_status !== 'suspended' && promo.lifecycle_status !== 'withdrawn'
  const isPending = rev.status === 'pending'

  return (
    <article className="av2-panel av2-detail" aria-label={`Ưu đãi ${rev.title}`}>
      <div className="av2-detail-head">
        <div>
          <p className="av2-overline">
            Ưu đãi {promo.id} · {promo.venue_name} · Phiên bản #{rev.revision_number}
          </p>
          <h2>{rev.title}</h2>
        </div>
        <div className="av2-badges">
          <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
          {promo.is_public_active && <span className="staff-badge info">Đang công khai</span>}
        </div>
      </div>

      <div className="av2-promo-hero">
        <span className="av2-promo-mark" aria-hidden="true">%</span>
        <div>
          <p className="av2-overline muted">Nội dung ưu đãi</p>
          <b>{rev.discount_label ? `${rev.discount_label} · ` : ''}{rev.description || rev.title}</b>
          <small>{rev.starts_at_vn} → {rev.ends_at_vn}</small>
        </div>
      </div>

      <dl className="av2-kv av2-kv-rows">
        <div>
          <dt>Điều kiện áp dụng</dt>
          <dd>{rev.conditions || 'Chưa nhập'}</dd>
        </div>
        <div>
          <dt>Thời gian</dt>
          <dd>{rev.starts_at_vn} → {rev.ends_at_vn}</dd>
        </div>
        <div>
          <dt>Nhà hàng liên kết</dt>
          <dd>{promo.venue_name} · {getVenueStatusMeta(promo.venue_status).label}</dd>
        </div>
        {rev.decision_reason && (
          <div>
            <dt>Ghi chú/Lý do gần nhất</dt>
            <dd>{rev.decision_reason}</dd>
          </div>
        )}
      </dl>

      {promo.has_published_version && promo.published_revision && promo.published_revision.id !== rev.id && (
        <p className="av2-note info">
          <b>Đang có bản đã duyệt trước đó (Phiên bản #{promo.published_revision.revision_number}):</b> {promo.published_revision.title}
        </p>
      )}

      {promo.audits.length > 0 && (
        <section className="av2-history" aria-label="Lịch sử kiểm duyệt">
          <p className="av2-overline muted">Lịch sử kiểm duyệt · {promo.audits.length}</p>
          <ol className="av2-timeline">
            {promo.audits.map((audit) => (
              <li key={audit.id} className={`tone-${audit.to_status}`}>
                <b>{getPromotionAuditActionLabel(audit.action)} · {getPromotionStatusMeta(audit.to_status).label}</b>
                <span>Phiên bản #{audit.revision_number} · {audit.actor_id}</span>
                {audit.reason && <p>{audit.reason}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {actionMode && (
        <AdminReasonForm
          label={actionMode === 'reject' ? 'Lý do từ chối' : 'Lý do tạm ngưng'}
          placeholder={actionMode === 'reject' ? 'Nhập lý do từ chối bắt buộc...' : 'Nhập lý do tạm ngưng bắt buộc...'}
          confirmLabel={actionMode === 'reject' ? 'Xác nhận từ chối' : 'Xác nhận tạm ngưng'}
          value={reasonInput}
          saving={saving}
          onChange={onReasonChange}
          onConfirm={onConfirmAction}
          onCancel={onCancelAction}
        />
      )}

      {(isPending || canSuspend) && (
        <footer className="av2-detail-foot">
          {isPending && (
            <button type="button" className="av2-btn av2-btn-danger" disabled={saving} onClick={() => onStartAction('reject')}>
              Từ chối
            </button>
          )}
          <span className="av2-spacer" />
          {canSuspend && (
            <button type="button" className="av2-btn av2-btn-dark" disabled={saving} onClick={() => onStartAction('suspend')}>
              Tạm ngưng
            </button>
          )}
          {isPending && (
            <button type="button" className="av2-btn av2-btn-success" disabled={saving} onClick={onApprove}>
              Duyệt
            </button>
          )}
        </footer>
      )}
    </article>
  )
}
