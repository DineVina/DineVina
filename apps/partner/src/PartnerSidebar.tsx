import { useRef } from 'react'
import type { ReactNode } from 'react'
import { getActorRoleLabel, useModalFocus } from '@dinevina/shared'
import type { StaffVenueOption } from '@dinevina/shared'

export type PartnerTab = 'queue' | 'onboarding' | 'menu' | 'f7' | 'events' | 'promotions'

export const PARTNER_TAB_LABELS: Record<PartnerTab, string> = {
  queue: 'Xử lý đặt bàn',
  events: 'Yêu cầu tiệc',
  f7: 'Lịch mở cửa & Tổng quan',
  onboarding: 'Hồ sơ nhà hàng',
  menu: 'Quản lý menu',
  promotions: 'Khuyến mãi',
}

/* Lucide icons (ISC) — same set as the Figma "Sidebar/Business" component. */
const ICON_PATHS: Record<PartnerTab | 'logout' | 'chevron' | 'menu', ReactNode> = {
  queue: <><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" /><path d="M16 2v4M8 2v4M3 10h5" /><path d="M17.5 17.5 16 16.3V14" /><circle cx="16" cy="16" r="6" /></>,
  events: <><path d="M5.8 11.3 2 22l10.7-3.79" /><path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01" /><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" /><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17" /><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7" /><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z" /></>,
  f7: <><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M3 10h18M8 2v4M17 14h-6M13 18H7M7 14h.01M17 18h.01" /></>,
  onboarding: <><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" /><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4M2 7h20" /><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7" /></>,
  menu: <><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></>,
  promotions: <><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" /><path d="m15 9-6 6M9 9h.01M15 15h.01" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></>,
  chevron: <path d="m15 18-6-6 6-6" />,
}

export function PartnerIcon({ name }: { name: keyof typeof ICON_PATHS }) {
  return (
    <svg className="pv2-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name]}
    </svg>
  )
}

const NAV_GROUPS: { label: string; tabs: PartnerTab[] }[] = [
  { label: 'Vận hành', tabs: ['queue', 'events', 'f7'] },
  { label: 'Quản lý nhà hàng', tabs: ['onboarding', 'menu', 'promotions'] },
]

function initials(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'DV'
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase()
}

export default function PartnerSidebar({
  tab,
  onSelect,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onCloseMobile,
  venues,
  displayName,
  onSignOut,
}: {
  tab: PartnerTab
  onSelect: (tab: PartnerTab) => void
  collapsed: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  venues: StaffVenueOption[]
  displayName: string
  onSignOut: () => void
}) {
  const sidebarRef = useRef<HTMLElement>(null)
  useModalFocus(sidebarRef, mobileOpen, onCloseMobile)
  const firstVenue = venues[0]
  const venueTitle = firstVenue?.name ?? 'Chưa có nhà hàng'
  const venueMeta = venues.length > 1
    ? `${venues.length} nhà hàng được phân quyền`
    : firstVenue ? '1 nhà hàng được phân quyền' : 'Gửi hồ sơ để bắt đầu'

  return (
    <aside
      ref={sidebarRef}
      id="partner-sidebar"
      className={`pv2-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-open' : ''}`}
      aria-label="Điều hướng cổng đối tác"
    >
      <div className="pv2-brand">
        <a className="pv2-logo" href="/" aria-label="DineVina - Tổng quan đối tác">
          <span className="pv2-logo-mark" aria-hidden="true">D</span>
          <span className="pv2-logo-text">Dine<span>Vina</span></span>
        </a>
        <span className="pv2-role">Cổng đối tác</span>
        <button
          type="button"
          className="pv2-collapse"
          onClick={onToggleCollapsed}
          aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
          aria-expanded={!collapsed}
          aria-controls="partner-sidebar"
        >
          <PartnerIcon name="chevron" />
        </button>
      </div>

      <div className="pv2-venue" title={venues.map((venue) => venue.name).join(', ')}>
        <span className="pv2-venue-thumb" aria-hidden="true">{initials(venueTitle)}</span>
        <span className="pv2-venue-text">
          <b>{venueTitle}</b>
          <small>{venueMeta}</small>
        </span>
      </div>

      <div className="pv2-nav" role="tablist" aria-orientation="vertical" aria-label="Phân hệ đối tác">
        {NAV_GROUPS.map((group) => (
          <div className="pv2-nav-group" key={group.label}>
            <p className="pv2-nav-label">{group.label}</p>
            {group.tabs.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`pv2-nav-item${tab === key ? ' active' : ''}`}
                title={collapsed ? PARTNER_TAB_LABELS[key] : undefined}
                onClick={() => { onSelect(key); onCloseMobile() }}
              >
                <PartnerIcon name={key} />
                <span>{PARTNER_TAB_LABELS[key]}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="pv2-user">
        <span className="pv2-avatar" aria-hidden="true">{initials(displayName)}</span>
        <span className="pv2-user-text">
          <b>{displayName}</b>
          <small>{getActorRoleLabel('partner_staff')}</small>
        </span>
        <button type="button" className="pv2-signout" onClick={onSignOut} aria-label="Đăng xuất" title="Đăng xuất">
          <PartnerIcon name="logout" />
        </button>
      </div>
    </aside>
  )
}
