import {
  VENUE_REQUIRED_FIELD_LABELS,
  getVenueAuditActionLabel,
  getVenueStatusMeta,
} from '@dinevina/shared'
import type { StaffVenueItem } from '@dinevina/shared'

export default function PartnerVenueCard({
  venue,
  saving,
  onEdit,
  onSubmitReview,
  selected = false,
  onSelect,
}: {
  venue: StaffVenueItem
  saving: boolean
  selected?: boolean
  onSelect?: (venue: StaffVenueItem) => void
  onEdit: (venue: StaffVenueItem) => void
  onSubmitReview: (venue: StaffVenueItem) => void
}) {
  const rev = venue.latest_revision
  const meta = getVenueStatusMeta(venue.lifecycle_status)
  const isTerminal = venue.lifecycle_status === 'rejected' || venue.lifecycle_status === 'suspended'

  return (
    <article className={`onboard-card pv2-list-row${selected ? ' is-selected' : ''}`}>
      <span className="pv2-row-thumb" aria-hidden="true">
        {rev.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
      </span>
      <div className="staff-card-top">
        <div>
          <div className="staff-card-title-row">
            <h4>
              <button type="button" className="pv2-row-select" aria-pressed={selected} onClick={() => onSelect?.(venue)}>
                {rev.name}
              </button>
            </h4>
            <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
            {venue.is_public && <span className="status-chip confirmed">Đang công khai trên F3</span>}
            {venue.is_sample && <span className="status-chip neutral">Dữ liệu mẫu</span>}
          </div>
          <p className="staff-meta-line">
            Mã: <code>{venue.id}</code> · Phiên bản #{rev.revision_number} · Chủ sở hữu: <b>{venue.owner_user_id}</b>
          </p>
        </div>

        <div className="record-actions">
          {!isTerminal && (
            <button type="button" className="outline-button" disabled={saving} onClick={() => onEdit(venue)}>
              Sửa hồ sơ
            </button>
          )}
          {rev.status === 'draft' && !isTerminal && (
            <button type="button" className="primary-button small" disabled={saving} onClick={() => onSubmitReview(venue)}>
              Gửi duyệt
            </button>
          )}
        </div>
      </div>

      <div className="onboard-card-main">
        <div className="onboard-thumb">
          {rev.cover_image ? (
            <img src={rev.cover_image} alt={`Ảnh bìa ${rev.name}`} />
          ) : (
            <span>Chưa có ảnh bìa</span>
          )}
        </div>

        <div className="onboard-meta-grid">
          <span><b>Quận:</b> {rev.district || 'Chưa nhập'}</span>
          <span><b>Ẩm thực:</b> {rev.cuisine || 'Chưa nhập'}</span>
          <span><b>Khoảng giá:</b> {rev.price_range || 'Chưa nhập'}</span>
          <span><b>Sức chứa:</b> {rev.max_capacity > 0 ? `${rev.max_capacity} khách` : 'Chưa nhập'}</span>
          <span><b>Giờ mở cửa:</b> {rev.opening_hours || 'Chưa nhập'}</span>
          <span><b>Điện thoại:</b> {rev.contact_phone || 'Chưa nhập'}</span>
          <span className="promo-span-full"><b>Địa chỉ:</b> {rev.address || 'Chưa nhập'}</span>
        </div>
      </div>

      {rev.description && <p className="live-promo-desc">{rev.description}</p>}

      {rev.status === 'draft' && rev.missing_required_fields.length > 0 && (
        <div className="onboard-missing-note" role="note">
          <b>Chưa đủ điều kiện gửi duyệt — còn thiếu:</b>{' '}
          {rev.missing_required_fields.map((f) => VENUE_REQUIRED_FIELD_LABELS[f] || f).join(', ')}.
        </div>
      )}

      {rev.status === 'returned' && rev.decision_reason && (
        <div className="promo-reason-alert" role="note">
          <b>Lý do cần sửa từ quản trị viên:</b> {rev.decision_reason}
        </div>
      )}

      {venue.lifecycle_status === 'suspended' && rev.decision_reason && (
        <div className="promo-reason-alert" role="note">
          <b>Lý do tạm ngưng:</b> {rev.decision_reason}
        </div>
      )}

      {venue.has_published_version && venue.published_revision && venue.published_revision.id !== rev.id && (
        <div className="promo-live-note">
          <b>Bản đang công khai cho khách (Rev #{venue.published_revision.revision_number}):</b> {venue.published_revision.name}
        </div>
      )}

      {venue.audits.length > 0 && (
        <details className="promo-audit-summary">
          <summary>Lịch sử trạng thái hồ sơ ({venue.audits.length})</summary>
          <ul className="promo-audit-list">
            {venue.audits.map((audit) => (
              <li key={audit.id}>
                <b>{audit.created_at_vn}</b> · Rev #{audit.revision_number} · <b>{getVenueAuditActionLabel(audit.action)}</b> ({audit.to_status}) bởi <code>{audit.actor_id}</code>
                {audit.reason ? ` — ${audit.reason}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  )
}
