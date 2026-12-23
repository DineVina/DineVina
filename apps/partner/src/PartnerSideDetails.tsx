import {
  getPromotionStatusMeta,
  getVenueAuditActionLabel,
  getVenueStatusMeta,
} from '@dinevina/shared'
import type { StaffPromotion, StaffVenueItem } from '@dinevina/shared'

/* Cột chi tiết bên phải của tab Hồ sơ nhà hàng / Khuyến mãi (Figma B2-list, B10). */

export function PartnerVenueSideDetail({
  venue,
  saving,
  onEdit,
}: {
  venue: StaffVenueItem
  saving: boolean
  onEdit: (venue: StaffVenueItem) => void
}) {
  const rev = venue.latest_revision
  const meta = getVenueStatusMeta(venue.lifecycle_status)
  const isTerminal = venue.lifecycle_status === 'rejected' || venue.lifecycle_status === 'suspended'

  return (
    <aside className="pv2-side-card" aria-label={`Chi tiết hồ sơ ${rev.name}`}>
      <div className="pv2-side-head">
        <h3>{rev.name}</h3>
        <span className={`status-chip ${meta.tone}`}>{meta.label}</span>
      </div>
      {venue.is_public && <p className="pv2-side-live">Đang công khai với khách</p>}
      {rev.cover_image && <img className="pv2-side-cover" src={rev.cover_image} alt={`Ảnh bìa ${rev.name}`} />}
      <p className="pv2-side-meta">
        Mã: {venue.id} · Phiên bản #{rev.revision_number} · Chủ sở hữu: {venue.owner_user_id}
      </p>
      <p className="pv2-side-meta">
        Quận: {rev.district || 'Chưa nhập'} · Ẩm thực: {rev.cuisine || 'Chưa nhập'} · Khoảng giá: {rev.price_range || 'Chưa nhập'} ·
        Sức chứa: {rev.max_capacity > 0 ? `${rev.max_capacity} khách` : 'Chưa nhập'} · Giờ mở cửa: {rev.opening_hours || 'Chưa nhập'} ·
        Điện thoại: {rev.contact_phone || 'Chưa nhập'}
      </p>
      <p className="pv2-side-meta">Địa chỉ: {rev.address || 'Chưa nhập'}</p>
      {rev.description && <p className="pv2-side-desc">{rev.description}</p>}

      {venue.audits.length > 0 && (
        <div className="pv2-side-history">
          <h4>Lịch sử trạng thái hồ sơ ({venue.audits.length})</h4>
          <ul>
            {venue.audits.map((audit) => (
              <li key={audit.id}>
                {audit.created_at_vn} · Rev #{audit.revision_number} · {getVenueAuditActionLabel(audit.action)} ({audit.to_status}) bởi {audit.actor_id}
                {audit.reason ? ` — ${audit.reason}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isTerminal && (
        <div className="pv2-side-foot">
          <button type="button" className="primary-button small" disabled={saving} onClick={() => onEdit(venue)}>
            Sửa hồ sơ
          </button>
        </div>
      )}
    </aside>
  )
}

export function PartnerPromotionSideDetail({
  promo,
  saving,
  onEdit,
}: {
  promo: StaffPromotion
  saving: boolean
  onEdit: (promo: StaffPromotion) => void
}) {
  const rev = promo.latest_revision
  const meta = getPromotionStatusMeta(promo.lifecycle_status)
  const isTerminal = promo.lifecycle_status === 'withdrawn' || promo.lifecycle_status === 'suspended'

  return (
    <aside className="pv2-side-card" aria-label={`Chi tiết khuyến mãi ${rev.title}`}>
      <div className="pv2-side-head">
        <h3>{rev.title}</h3>
        <span className={`status-chip ${meta.tone}`}>{meta.label}</span>
      </div>
      {promo.is_public_active && <p className="pv2-side-live">Đang hiển thị công khai</p>}
      <p className="pv2-side-meta">
        Phiên bản #{rev.revision_number} · Hiệu lực: {rev.starts_at_vn} → {rev.ends_at_vn} (Asia/Ho_Chi_Minh)
        {rev.discount_label ? ` · ${rev.discount_label}` : ''}
      </p>
      {rev.description && <p className="pv2-side-desc">{rev.description}</p>}
      {rev.conditions && <p className="pv2-side-meta">Điều kiện: {rev.conditions}</p>}

      {promo.audits.length > 0 && (
        <div className="pv2-side-history">
          <h4>Nhật ký kiểm duyệt ({promo.audits.length})</h4>
          <ul>
            {promo.audits.map((audit) => (
              <li key={audit.id}>
                Rev #{audit.revision_number} · {audit.action} ({audit.to_status}) bởi {audit.actor_id}
                {audit.reason ? ` — ${audit.reason}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isTerminal && (
        <div className="pv2-side-foot">
          <button type="button" className="primary-button small" disabled={saving} onClick={() => onEdit(promo)}>
            Sửa khuyến mãi
          </button>
        </div>
      )}
    </aside>
  )
}
