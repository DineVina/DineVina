import { isRbacDebugEnabled, type RbacProbeResult, type StaffVenueOption } from '@dinevina/shared'

export default function PartnerScopePanel({
  ownedVenues,
  probing,
  rbacProbe,
  onRunProbe,
}: {
  ownedVenues: StaffVenueOption[]
  probing: boolean
  rbacProbe: RbacProbeResult | null
  onRunProbe: (kind: 'customer-role' | 'foreign-venue') => void
}) {
  const showRbacProbe = isRbacDebugEnabled(import.meta.env.DEV)
  return (
    <div className="staff-scope-box">
      <div className="staff-chip-group">
        <span id="partner-owned-venues-label">Nhà hàng bạn quản lý:</span>
        {ownedVenues.length > 0 ? (
          <ul className="staff-chips" aria-labelledby="partner-owned-venues-label">
            {ownedVenues.map((venue) => (
              <li key={venue.id} className="staff-scope-chip active readonly">
                {venue.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="staff-subtitle">
            Tài khoản chưa được gán nhà hàng nào. Hãy đăng ký nhà hàng ở tab “Hồ sơ nhà hàng”.
          </p>
        )}
      </div>

      {showRbacProbe && (
        <details>
          <summary className="staff-rbac-summary">
            Kiểm tra phân quyền nâng cao
          </summary>
          <div className="staff-rbac-bar">
            <span>Kiểm tra phân quyền API:</span>
            <button
              type="button"
              className="outline-button"
              disabled={probing}
              onClick={() => onRunProbe('customer-role')}
            >
              Thử gọi Admin API (403)
            </button>
            <button
              type="button"
              className="outline-button"
              disabled={probing}
              onClick={() => onRunProbe('foreign-venue')}
            >
              Thử xem quán ngoài quyền (403)
            </button>
          </div>

          {rbacProbe && (
            <div
              className={`staff-probe-result ${rbacProbe.blocked ? 'ok' : 'warn'}`}
              role="status"
            >
              <b>
                {rbacProbe.blocked ? '✓ Phân quyền đã chặn đúng:' : 'Kết quả kiểm tra:'} HTTP{' '}
                {rbacProbe.status} · {rbacProbe.code}
              </b>
              <span>
                Endpoint: <code>{rbacProbe.endpoint}</code> · Role gửi đi:{' '}
                <code>{rbacProbe.roleSent}</code> — {rbacProbe.message}
              </span>
            </div>
          )}
        </details>
      )}
    </div>
  )
}
