import type { RbacProbeResult, StaffVenueOption } from '@dinevina/shared'

export default function PartnerScopePanel({
  staffId,
  onStaffIdChange,
  onStaffIdCommit,
  venueOptions,
  ownedVenues,
  onToggleVenue,
  probing,
  rbacProbe,
  onRunProbe,
}: {
  staffId: string
  onStaffIdChange: (value: string) => void
  onStaffIdCommit?: () => void
  venueOptions: StaffVenueOption[]
  ownedVenues: string[]
  onToggleVenue: (venueId: string) => void
  probing: boolean
  rbacProbe: RbacProbeResult | null
  onRunProbe: (kind: 'customer-role' | 'foreign-venue') => void
}) {
  const quickScopeVenues = venueOptions.slice(0, 6)

  return (
    <div className="staff-scope-box">
      <div className="staff-scope-row">
        <label className="staff-inline-field">
          <span>Mã nhân viên</span>
          <input
            value={staffId}
            onChange={(event) => onStaffIdChange(event.target.value)}
            onBlur={() => onStaffIdCommit?.()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onStaffIdCommit?.()
              }
            }}
            placeholder="partner-001"
          />
        </label>
        <div className="staff-chip-group">
          <span>Nhà hàng được phân quyền:</span>
          <div className="staff-chips">
            {quickScopeVenues.map((venue) => {
              const active = ownedVenues.includes(venue.id)
              return (
                <button
                  key={venue.id}
                  type="button"
                  aria-pressed={active}
                  className={`staff-scope-chip ${active ? 'active' : ''}`}
                  onClick={() => onToggleVenue(venue.id)}
                >
                  {active ? '✓ ' : '+ '}
                  {venue.name}
                </button>
              )
            })}
          </div>
        </div>
      </div>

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
            Thử gọi bằng quyền Thực khách (403)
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
    </div>
  )
}
