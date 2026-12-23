import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_PAGE_SIZE, apiFetch, mapSummaryToVenue } from '@dinevina/shared'
import type { ApiVenueListResponse, AvailableFilters, Venue } from '@dinevina/shared'
import { buildVenueSearchParams } from './venueFilters'

type VenueSearch = {
  query: string
  area: string
  cuisine: string
  priceRange: string
  offer: string
  amenity: string
  sort: string
  partySize?: number
  excludeVenueId?: string
  enabled: boolean
}

export function useVenueSearch({
  query, area, cuisine, priceRange, offer, amenity, sort, partySize, excludeVenueId, enabled,
}: VenueSearch) {
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [venues, setVenues] = useState<Venue[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [availableFilters, setAvailableFilters] = useState<AvailableFilters | null>(null)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    const params = buildVenueSearchParams({
      q: debouncedQuery, area, cuisine, priceRange, offer, amenity, sort,
      partySize, excludeVenueId, page, pageSize: DEFAULT_PAGE_SIZE,
    })

    setLoading(true)
    apiFetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<ApiVenueListResponse>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setVenues(data.items.map(mapSummaryToVenue))
        setTotal(data.total)
        if (data.available_filters) setAvailableFilters(data.available_filters)
        setConnected(true)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setVenues([])
        setTotal(0)
        setConnected(false)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [amenity, area, cuisine, debouncedQuery, enabled, excludeVenueId, offer, page, partySize, priceRange, reloadTick, sort])

  useEffect(() => { setPage(1) }, [amenity, area, cuisine, debouncedQuery, excludeVenueId, offer, partySize, priceRange, sort])

  const reload = useCallback(() => setReloadTick((value) => value + 1), [])

  return { venues, total, page, setPage, availableFilters, connected, loading, reload }
}
