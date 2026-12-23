import {
  HCMC_DISTRICT_OPTIONS,
  getVenueAuditActionLabel,
  getVenueStatusMeta,
} from '@dinevina/shared'
import type { StaffVenueItem } from '@dinevina/shared'
import { AdminIcon } from './AdminSidebar'
import AdminReasonForm from './AdminReasonForm'

const orMissing = (value: string | number | null | undefined) => (value ? String(value) : 'Chưa nhập')

export default function AdminVenueDetail({
  venue,
  saving,
  actionMode,
  reasonInput,
  onApprove,
  onStartAction,
  onReasonChange,
  onConfirmAction,
  onCancelAction,
}: {
  venue: StaffVenueItem
  saving: boolean
  actionMode: 'return' | 'suspend' | null
  reasonInput: string
  onApprove: () => void
  onStartAction: (type: 'return' | 'suspend') => void
  onReasonChange: (value: string) => void
  onConfirmAction: () => void
  onCancelAction: () => void
}) {
  const rev = venue.latest_revision
  const meta = getVenueStatusMeta(venue.lifecycle_status)
  const canSuspend = venue.published_status !== 'suspended' && venue.lifecycle_status !== 'rejected'
  const inHcmc = (HCMC_DISTRICT_OPTIONS as readonly string[]).includes(rev.district)
  const missing = rev.missing_required_fields ?? []
  const budget = rev.min_budget_vnd || rev.max_budget_vnd
    ? `${rev.min_budget_vnd.toLocaleString('vi-VN')} – ${rev.max_budget_vnd.toLocaleString('vi-VN')} ₫`
    : rev.price_range

  const rows: [string, string][] = [
    ['Quận / địa chỉ', [rev.district, rev.address].filter(Boolean).join(' · ') || 'Chưa nhập'],
    ['Ẩm thực', orMissing(rev.cuisine)],
    ['Giá trung bình', orMissing(budget)],
    ['Tổng sức chứa', rev.max_capacity > 0 ? `${rev.max_capacity} chỗ` : 'Chưa nhập'],
    ['Giờ mở cửa', orMissing(rev.opening_hours)],
    ['Hotline', orMissing(rev.contact_phone)],
    ['Tiện ích', rev.amenities.length > 0 ? rev.amenities.join(', ') : 'Chưa khai báo'],
    ['Chủ sở hữu (owner_user_id)', venue.owner_user_id],
    ['Mô tả', orMissing(rev.description)],
    ['Chính sách hủy', orMissing(rev.cancellation_policy)],
  ]
  if (rev.tagline) rows.push(['Khẩu hiệu', rev.tagline])

  return (
    <article className="av2-panel av2-detail" aria-label={`Hồ sơ ${rev.name}`}>
      <div className="av2-detail-head">
        <div>
          <p className="av2-overline">
            Hồ sơ {venue.id} · Phiên bản #{rev.revision_number}
            {rev.submitted_at_vn ? ` · Gửi ${rev.submitted_at_vn}` : ''}
          </p>
          <h2>{rev.name}</h2>
        </div>
        <div className="av2-badges">
          <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
          {venue.is_public && <span className="staff-badge info">Hiển thị công khai</span>}
          {venue.is_sample && <span className="staff-badge muted">Dữ liệu mẫu</span>}
        </div>
      </div>

      <dl className="av2-kv">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <figure className="av2-cover">
        {rev.cover_image ? <img src={rev.cover_image} alt={`Ảnh bìa ${rev.name}`} /> : null}
        <figcaption>{rev.cover_image ? 'Ảnh bìa (cover_image)' : 'Chưa có ảnh bìa'}</figcaption>
      </figure>

      <div className="av2-soft-box">
        <p className="av2-overline muted">Danh sách kiểm tra</p>
        <ul className="av2-checklist">
          <li className={inHcmc ? 'ok' : 'bad'}>
            <AdminIcon name={inHcmc ? 'check' : 'x'} />
            {inHcmc ? 'Quận thuộc TP.HCM' : `Quận "${rev.district || 'trống'}" chưa thuộc danh sách TP.HCM`}
          </li>
          <li className={missing.length === 0 ? 'ok' : 'bad'}>
            <AdminIcon name={missing.length === 0 ? 'check' : 'x'} />
            {missing.length === 0 ? 'Đủ trường bắt buộc' : `Còn thiếu: ${missing.join(', ')}`}
          </li>
        </ul>
      </div>

      {rev.decision_reason && (
        <p className="av2-note"><b>Lý do/Ghi chú kiểm duyệt gần nhất:</b> {rev.decision_reason}</p>
      )}

      {venue.has_published_version && venue.published_revision && venue.published_revision.id !== rev.id && (
        <p className="av2-note info">
          <b>Bản đang công khai (Phiên bản #{venue.published_revision.revision_number}):</b> {venue.published_revision.name}
        </p>
      )}

      {venue.audits.length > 0 && (
        <section className="av2-history" aria-label="Lịch sử kiểm duyệt">
          <p className="av2-overline muted">Lịch sử kiểm duyệt (bất biến) · {venue.audits.length}</p>
          <ol className="av2-timeline">
            {venue.audits.map((audit) => (
              <li key={audit.id} className={`tone-${audit.to_status}`}>
                <b>{getVenueAuditActionLabel(audit.action)} · {getVenueStatusMeta(audit.to_status).label}</b>
                <span>{audit.created_at_vn} · Phiên bản #{audit.revision_number} · {audit.actor_id}</span>
                {audit.reason && <p>{audit.reason}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {actionMode && (
        <AdminReasonForm
          label={actionMode === 'return' ? 'Lý do trả sửa' : 'Lý do tạm ngưng'}
          placeholder={
            actionMode === 'return'
              ? 'Nhập lý do yêu cầu đối tác sửa hồ sơ (bắt buộc)...'
              : 'Nhập lý do tạm ngưng nhà hàng (bắt buộc)...'
          }
          confirmLabel={actionMode === 'return' ? 'Xác nhận trả sửa' : 'Xác nhận tạm ngưng'}
          value={reasonInput}
          saving={saving}
          onChange={onReasonChange}
          onConfirm={onConfirmAction}
          onCancel={onCancelAction}
        />
      )}

      <footer className="av2-detail-foot">
        <p>Chỉ nhà hàng Đã duyệt mới hiển thị công khai (FR-2.4).</p>
        {canSuspend && (
          <button type="button" className="av2-btn av2-btn-dark" disabled={saving} onClick={() => onStartAction('suspend')}>
            Tạm ngưng
          </button>
        )}
        {rev.status === 'pending' && (
          <>
            <button type="button" className="av2-btn av2-btn-danger" disabled={saving} onClick={() => onStartAction('return')}>
              Trả sửa
            </button>
            <button type="button" className="av2-btn av2-btn-success" disabled={saving} onClick={onApprove}>
              Duyệt
            </button>
          </>
        )}
      </footer>
    </article>
  )
}
