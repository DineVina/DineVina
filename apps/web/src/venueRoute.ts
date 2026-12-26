import { useCallback, useEffect, useRef, useState } from 'react'
import type { Venue } from '@dinevina/shared'

export type VenueTab = 'info' | 'offers'

export type VenueRoute = {
  id: string
  venue?: Venue
  tab: VenueTab
}

const VENUE_PATH = /^\/nha-hang\/([^/]+)\/?$/

export function venuePath(id: string | number) {
  return `/nha-hang/${encodeURIComponent(String(id))}`
}

function routeFromLocation(): VenueRoute | null {
  const match = window.location.pathname.match(VENUE_PATH)
  if (!match) return null
  const tab: VenueTab = new URLSearchParams(window.location.search).get('tab') === 'uu-dai' ? 'offers' : 'info'
  return { id: decodeURIComponent(match[1]), tab }
}

/**
 * Trang chi tiết nhà hàng /nha-hang/:id (Figma C-venue v2) trong SPA không có router.
 * Mở trang bằng history.pushState để giữ nguyên trạng thái tìm kiếm của trang chủ;
 * nút Back của trình duyệt quay lại đúng vị trí cuộn trước đó.
 */
export function useVenueRoute() {
  const [route, setRoute] = useState<VenueRoute | null>(routeFromLocation)
  const homeScroll = useRef(0)
  const onVenuePage = useRef(route !== null)

  useEffect(() => {
    const onPopState = () => {
      const next = routeFromLocation()
      const leavingVenue = onVenuePage.current && !next
      onVenuePage.current = next !== null
      setRoute(next)
      // Bấm link #section trên trang chủ cũng phát popstate; khi đó để trình duyệt tự cuộn tới section.
      if (leavingVenue) window.requestAnimationFrame(() => window.scrollTo(0, homeScroll.current))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const openVenue = useCallback((venue: Venue, tab: VenueTab = 'info') => {
    if (!routeFromLocation()) homeScroll.current = window.scrollY
    const search = tab === 'offers' ? '?tab=uu-dai' : ''
    window.history.pushState({ venueId: String(venue.id) }, '', venuePath(venue.id) + search)
    onVenuePage.current = true
    setRoute({ id: String(venue.id), venue, tab })
    window.scrollTo(0, 0)
  }, [])

  const leaveVenue = useCallback(() => {
    if (window.history.state?.venueId) {
      window.history.back()
      return
    }
    window.history.pushState(null, '', '/')
    onVenuePage.current = false
    setRoute(null)
    window.scrollTo(0, 0)
  }, [])

  return { venueRoute: route, openVenue, leaveVenue }
}

/**
 * Mở trang chủ bằng link có #section (vd. từ trang Giới thiệu): lúc trình duyệt tìm section thì React chưa dựng xong,
 * nên cuộn lại một lần khi danh sách nhà hàng đã tải và chiều cao trang đã ổn định.
 */
export function useInitialHashScroll(ready: boolean) {
  const done = useRef(false)

  useEffect(() => {
    if (!ready || done.current) return
    done.current = true
    // Đã cuộn rồi (khách tự cuộn, hoặc trình duyệt khôi phục vị trí khi tải lại trang) thì giữ nguyên.
    if (!window.location.hash || window.scrollY > 0) return
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
  }, [ready])
}
