import {
  getVenueAuditActionLabel,
  getVenueStatusMeta,
} from '@dinevina/shared'
import type { StaffVenueItem } from '@dinevina/shared'

export default function AdminVenueCard({
  venue,
  saving,
  expanded,
  actionMode,
  reasonInput,
  onToggleDetail,
  onApprove,
  onStartAction,
  onReasonChange,
  onConfirmAction,
  onCancelAction,
}: {
  venue: StaffVenueItem
  saving: boolean
  expanded: boolean
  actionMode: { id: string; type: 'return' | 'suspend' } | null
  reasonInput: string
  onToggleDetail: (venue: StaffVenueItem) => void
  onApprove: (venue: StaffVenueItem) => void
  onStartAction: (venueId: string, type: 'return' | 'suspend') => void
  onReasonChange: (value: string) => void
  onConfirmAction: (venue: StaffVenueItem) => void
  onCancelAction: () => void
}) {
  const rev = venue.latest_revision
  const meta = getVenueStatusMeta(venue.lifecycle_status)
  const isReturning = actionMode?.id === venue.id && actionMode.type === 'return'
  const isSuspending = actionMode?.id === venue.id && actionMode.type === 'suspend'

  return (
    <article className="onboard-card">
      <div className="staff-card-top">
        <div>
          <div className="staff-card-title-row">
            <h4>{rev.name}</h4>
            <span className={`staff-badge ${meta.tone}`}>{meta.label}</span>
            {venue.is_public && <span className="status-chip confirmed">Đang công khai trên F3</span>}
            {venue.is_sample && <span className="status-chip neutral">Dữ liệu mẫu</span>}
          </div>
          <p className="staff-meta-line">
            Mã: <code>{venue.id}</code> · Phiên bản #{rev.revision_number} · Chủ sở hữu: <b>{venue.owner_user_id}</b>
            {rev.submitted_at_vn ? ` · Gửi lúc: ${rev.submitted_at_vn}` : ''}
          </p>
        </div>

        <div className="record-actions">
          <button
            type="button"
            className="outline-button"
            disabled={saving}
            onClick={() => onToggleDetail(venue)}
          >
            {expanded ? 'Thu gọn' : 'Xem chi tiết'}
          </button>
          {rev.status === 'pending' && (
            <>
              <button
                type="button"
                className="primary-button small"
                disabled={saving}
                onClick={() => onApprove(venue)}
              >
                Duyệt
              </button>
              <button
                type="button"
                className="outline-button"
                disabled={saving}
                onClick={() => onStartAction(venue.id, 'return')}
              >
                Trả sửa
              </button>
            </>
          )}
          {venue.published_status !== 'suspended' && venue.lifecycle_status !== 'rejected' && (
            <button
              type="button"
              className="outline-button"
              disabled={saving}
              onClick={() => onStartAction(venue.id, 'suspend')}
            >
              Tạm ngưng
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

      {expanded && (
        <div className="onboard-detail-box">
          <div><b>Khẩu hiệu:</b> {rev.tagline || 'Không có'}</div>
          <div><b>Mức ngân sách (VNĐ):</b> {rev.min_budget_vnd.toLocaleString('vi-VN')}đ – {rev.max_budget_vnd.toLocaleString('vi-VN')}đ</div>
          <div><b>Tiện ích:</b> {rev.amenities.length > 0 ? rev.amenities.join(', ') : 'Chưa khai báo'}</div>
          <div><b>Chính sách hủy:</b> {rev.cancellation_policy}</div>
          <div><b>Ảnh bìa URL:</b> <code>{rev.cover_image || 'Chưa có'}</code></div>
        </div>
      )}

      {rev.decision_reason && (
        <p className="staff-meta-line">
          <b>Lý do/Ghi chú kiểm duyệt gần nhất:</b> {rev.decision_reason}
        </p>
      )}

      {venue.has_published_version && venue.published_revision && venue.published_revision.id !== rev.id && (
        <div className="promo-live-note">
          <b>Bản đang công khai trên F3 (Rev #{venue.published_revision.revision_number}):</b> {venue.published_revision.name}
        </div>
      )}

      {(isReturning || isSuspending) && (
        <div className="promo-inline-action">
          <input
            aria-label={isReturning ? 'Lý do trả sửa' : 'Lý do tạm ngưng'}
            value={reasonInput}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder={
              isReturning
                ? 'Nhập lý do yêu cầu đối tác sửa hồ sơ (bắt buộc)...'
                : 'Nhập lý do tạm ngưng nhà hàng (bắt buộc)...'
            }
          />
          <button
            type="button"
            className="primary-button small"
            disabled={saving}
            onClick={() => onConfirmAction(venue)}
          >
            {isReturning ? 'Xác nhận trả sửa' : 'Xác nhận tạm ngưng'}
          </button>
          <button
            type="button"
            className="outline-button"
            disabled={saving}
            onClick={onCancelAction}
          >
            Hủy
          </button>
        </div>
      )}

      {venue.audits.length > 0 && (
        <details className="promo-audit-summary">
          <summary>Lịch sử kiểm duyệt ({venue.audits.length})</summary>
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
