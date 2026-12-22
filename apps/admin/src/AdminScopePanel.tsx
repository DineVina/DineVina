import { isRbacDebugEnabled, type RbacProbeResult } from '@dinevina/shared'

export default function AdminScopePanel({
  adminId,
  onAdminIdChange,
  probing,
  rbacProbe,
  onRunProbe,
}: {
  adminId: string
  onAdminIdChange: (value: string) => void
  probing: boolean
  rbacProbe: RbacProbeResult | null
  onRunProbe: (kind: 'partner-role' | 'unauthenticated') => void
}) {
  // Bản build triển khai ẩn cả panel; dùng `?debug=rbac` khi cần demo phân quyền.
  if (!isRbacDebugEnabled(import.meta.env.DEV)) return null
  return (
    <div className="staff-scope-box">
      <div className="staff-scope-row">
        <label className="staff-inline-field">
          <span>Mã quản trị viên</span>
          <input
            value={adminId}
            onChange={(event) => onAdminIdChange(event.target.value)}
            placeholder="admin-001"
          />
        </label>
      </div>

      <details>
        <summary className="staff-rbac-summary">
          Kiểm tra phân quyền nâng cao
        </summary>
        <div className="staff-rbac-bar">
          <span>Kiểm tra quyền truy cập quản trị:</span>
          <button
            type="button"
            className="outline-button"
            disabled={probing}
            onClick={() => onRunProbe('partner-role')}
          >
            Thử gọi Partner API (403)
          </button>
          <button
            type="button"
            className="outline-button"
            disabled={probing}
            onClick={() => onRunProbe('unauthenticated')}
          >
            Thử không có Header xác thực (401)
          </button>
        </div>

        {rbacProbe && (
          <div
            className={`staff-probe-result ${rbacProbe.blocked ? 'ok' : 'warn'}`}
            role="status"
          >
            <b>
              {rbacProbe.blocked ? '✓ API đã chặn đúng phân quyền:' : 'Kết quả:'} HTTP{' '}
              {rbacProbe.status} · {rbacProbe.code}
            </b>
            <span>
              Endpoint: <code>{rbacProbe.endpoint}</code> · Role gửi đi:{' '}
              <code>{rbacProbe.roleSent}</code> — {rbacProbe.message}
            </span>
          </div>
        )}
      </details>
    </div>
  )
}
