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

  useEffect(() => {
    const onPopState = () => {
      const next = routeFromLocation()
      setRoute(next)
      if (!next) window.requestAnimationFrame(() => window.scrollTo(0, homeScroll.current))
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const openVenue = useCallback((venue: Venue, tab: VenueTab = 'info') => {
    if (!routeFromLocation()) homeScroll.current = window.scrollY
    const search = tab === 'offers' ? '?tab=uu-dai' : ''
    window.history.pushState({ venueId: String(venue.id) }, '', venuePath(venue.id) + search)
    setRoute({ id: String(venue.id), venue, tab })
    window.scrollTo(0, 0)
  }, [])

  const leaveVenue = useCallback(() => {
    if (window.history.state?.venueId) {
      window.history.back()
      return
    }
    window.history.pushState(null, '', '/')
    setRoute(null)
    window.scrollTo(0, 0)
  }, [])

  return { venueRoute: route, openVenue, leaveVenue }
}
