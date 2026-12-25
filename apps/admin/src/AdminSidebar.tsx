import { useRef } from 'react'
import type { ReactNode } from 'react'
import { useModalFocus } from '@dinevina/shared'

export type AdminTab = 'reservations' | 'events' | 'venues' | 'promotions'

export const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
  reservations: 'Hỗ trợ đặt bàn',
  events: 'Yêu cầu tiệc',
  venues: 'Duyệt nhà hàng',
  promotions: 'Duyệt khuyến mãi',
}

/* Lucide icons (ISC) — cùng bộ với component "Sidebar/Admin" trong Figma. */
const ICON_PATHS = {
  reservations: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  events: <><path d="M5.8 11.3 2 22l10.7-3.79" /><path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01" /><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" /><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17" /><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7" /><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z" /></>,
  venues: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
  promotions: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8" /></>,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  chevron: <path d="m15 18-6-6 6-6" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  check: <path d="M20 6 9 17l-5-5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  lock: <><rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
} satisfies Record<string, ReactNode>

export type AdminIconName = keyof typeof ICON_PATHS

export function AdminIcon({ name, className = 'av2-icon' }: { name: AdminIconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name]}
    </svg>
  )
}

const NAV_GROUPS: { label: string; tabs: AdminTab[] }[] = [
  { label: 'Hỗ trợ', tabs: ['reservations', 'events'] },
  { label: 'Kiểm duyệt', tabs: ['venues', 'promotions'] },
]

export function initials(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'AD'
  return words.slice(-2).map((word) => word[0]).join('').toUpperCase()
}

export default function AdminSidebar({
  tab,
  onSelect,
  counts,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  displayName,
  userId,
  onSignOut,
}: {
  tab: AdminTab | null
  onSelect: (tab: AdminTab) => void
  counts: Partial<Record<AdminTab, number>>
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  displayName: string
  userId: string
  onSignOut: () => void
}) {
  const sidebarRef = useRef<HTMLElement>(null)
  useModalFocus(sidebarRef, mobileOpen, onCloseMobile)

  return (
    <aside
      ref={sidebarRef}
      id="admin-sidebar"
      className={`av2-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-open' : ''}`}
      aria-label="Điều hướng trang quản trị"
    >
      <div className="av2-brand">
        <a className="av2-logo" href="/" aria-label="DineVina - Trang quản trị">
          <span className="av2-logo-mark" aria-hidden="true">D</span>
          <span className="av2-logo-text">Dine<span>Vina</span></span>
        </a>
        <span className="av2-role">Admin Console</span>
        <button
          type="button"
          className="av2-collapse"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          aria-expanded={!collapsed}
          aria-controls="admin-sidebar"
        >
          <AdminIcon name="chevron" />
        </button>
      </div>

      <div className="av2-nav" role="tablist" aria-orientation="vertical" aria-label="Phân hệ quản trị">
        {NAV_GROUPS.map((group) => (
          <div className="av2-nav-group" key={group.label}>
            <p className="av2-nav-label">{group.label}</p>
            {group.tabs.map((key) => {
              const count = counts[key]
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`av2-nav-item${tab === key ? ' active' : ''}`}
                  title={collapsed ? ADMIN_TAB_LABELS[key] : undefined}
                  onClick={() => { onSelect(key); onCloseMobile() }}
                >
                  <AdminIcon name={key} />
                  <span className="av2-nav-text">{ADMIN_TAB_LABELS[key]}</span>
                  {count ? <span className="av2-nav-count" aria-label={`${count} đang chờ`}>{count}</span> : null}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <div className="av2-user">
        <span className="av2-avatar" aria-hidden="true">{initials(displayName)}</span>
        <span className="av2-user-text">
          <b title={`${displayName} (${userId})`}>{displayName}</b>
          <small>Quản trị viên · {userId}</small>
        </span>
        <button type="button" className="av2-signout" onClick={onSignOut} aria-label="Đăng xuất" title="Đăng xuất">
          <AdminIcon name="logout" />
        </button>
      </div>
    </aside>
  )
}
