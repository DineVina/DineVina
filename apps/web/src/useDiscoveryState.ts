import { useEffect, useMemo, useState } from 'react'
import { apiFetch, fetchVenueFilters, mapSummaryToVenue, pickOptionLabel } from '@dinevina/shared'
import type { ApiVenueSummary, FilterOptionItem, FilterOptionsResponse, Venue } from '@dinevina/shared'
import {
  BUSINESS_TYPE_OPTIONS,
  CATEGORY_CHIPS,
  MEAL_OPTIONS,
  OFFER_OPTIONS,
  PRICE_OPTIONS,
  PRIVATE_ROOM_OPTIONS,
  PURPOSE_OPTIONS,
  SORT_OPTIONS,
} from './discoveryConstants'
import type { MealValue, OfferValue, PriceValue, PrivateRoomValue, SortValue } from './discoveryConstants'
import { useT } from './i18n'

function fallbackOptionList(values: string[]): FilterOptionItem[] {
  return values.map((v) => ({ value: v, label_vi: v, label_en: v, aliases: [v] }))
}

function normalizeFacetOptions(
  structured: FilterOptionItem[] | undefined,
  legacy: string[] | undefined,
): FilterOptionItem[] {
  if (structured && structured.length > 0) return structured
  return fallbackOptionList(legacy ?? [])
}

export function useDiscoveryState() {
  const { locale, t } = useT()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [area, setArea] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [categoryChip, setCategoryChip] = useState('')
  const [amenity, setAmenity] = useState('')
  const [sort, setSort] = useState<SortValue>('rating')
  const [priceRange, setPriceRange] = useState<PriceValue>('')
  const [purpose, setPurpose] = useState('')
  const [offer, setOffer] = useState<OfferValue>('')
  const [privateRoom, setPrivateRoom] = useState<PrivateRoomValue>('')
  const [meal, setMeal] = useState<MealValue>('')
  const [businessType, setBusinessType] = useState('')
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false)

  const [facets, setFacets] = useState<FilterOptionsResponse | null>(null)
  const [filterLoadError, setFilterLoadError] = useState(false)
  const [venuesData, setVenuesData] = useState<Venue[]>([])
  const [apiConnected, setApiConnected] = useState(false)
  const [loadingVenues, setLoadingVenues] = useState(true)
  const [venueReloadTick, setVenueReloadTick] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    setFilterLoadError(false)
    fetchVenueFilters<FilterOptionsResponse>(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setFacets(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFilterLoadError(true)
      })
    return () => controller.abort()
  }, [venueReloadTick])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams()
    const chipKeyword = CATEGORY_CHIPS.find((c) => c.id === categoryChip)?.keyword ?? ''
    const effectiveQ = debouncedQuery.trim() || chipKeyword
    if (effectiveQ) params.set('q', effectiveQ)
    if (area) params.set('district', area)
    if (cuisine) params.set('cuisine', cuisine)

    if (priceRange === 'under200') params.set('max_budget', '200000')
    else if (priceRange === '200to400') {
      params.set('min_budget', '200000')
      params.set('max_budget', '400000')
    } else if (priceRange === 'over400') params.set('min_budget', '400000')

    if (amenity) params.set('amenity', amenity)
    else if (privateRoom === 'yes') params.set('amenity', 'private_room')

    params.set('sort', sort)
    params.set('page_size', '50')

    setLoadingVenues(true)
    apiFetch(`/api/venues?${params.toString()}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<{
          total: number
          items: ApiVenueSummary[]
          available_filters?: FilterOptionsResponse
        }>
      })
      .then((data) => {
        if (controller.signal.aborted) return
        setVenuesData(
          data.items
            .filter((item) => item.sample_label !== 'F5 branch selection demo')
            .map(mapSummaryToVenue),
        )
        if (data.available_filters) {
          setFacets(data.available_filters)
          setFilterLoadError(false)
        }
        setApiConnected(true)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setVenuesData([])
        setApiConnected(false)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingVenues(false)
      })

    return () => controller.abort()
  }, [amenity, area, categoryChip, cuisine, debouncedQuery, priceRange, privateRoom, sort, venueReloadTick])

  const districtOptions = useMemo(
    () => normalizeFacetOptions(facets?.district_options, facets?.districts),
    [facets],
  )
  const cuisineOptions = useMemo(
    () => normalizeFacetOptions(facets?.cuisine_options, facets?.cuisines),
    [facets],
  )
  const amenityOptions = useMemo(
    () => normalizeFacetOptions(facets?.amenity_options, facets?.amenities),
    [facets],
  )

  const filteredVenues = useMemo(() => {
    const purposeDef = PURPOSE_OPTIONS.find((item) => item.value === purpose)
    const bizDef = BUSINESS_TYPE_OPTIONS.find((item) => item.value === businessType)
    return venuesData.filter((venue) => {
      const hay = `${venue.description} ${venue.reason} ${venue.cuisine} ${venue.tags.join(' ')} ${venue.amenities.join(' ')}`.toLocaleLowerCase('vi-VN')
      const matchesPurpose = !purposeDef || purposeDef.needles.some((needle) => hay.includes(needle))
      const promos = venue.activePromotions ?? []
      const matchesOffer = !offer
        || (offer === 'has_deal' && promos.length > 0)
        || (offer === 'discount_15' && promos.some((p) => p.discount_type === 'percent' && p.discount_value >= 15))
      const matchesPrivateRoom = !privateRoom || venue.amenities.some((a) => {
        const low = a.toLocaleLowerCase('vi-VN')
        return low.includes('phòng riêng') || low.includes('private room') || low.includes('vip')
      })
      const matchesMeal = !meal || meal === 'dinner'
        || (meal === 'lunch' && !venue.hours.startsWith('17'))
        || (meal === 'late' && venue.hours.includes('23'))
      const matchesBusinessType = !bizDef || bizDef.needles.some((needle) => hay.includes(needle))
      return matchesPurpose && matchesOffer && matchesPrivateRoom && matchesMeal && matchesBusinessType
    })
  }, [businessType, meal, offer, privateRoom, purpose, venuesData])

  const activeFilters = useMemo(() => {
    const findLabel = (opts: FilterOptionItem[], value: string) => {
      const found = opts.find((opt) => opt.value === value)
      return found ? pickOptionLabel(found, locale) : value
    }
    const items: string[] = []
    if (area) items.push(findLabel(districtOptions, area))
    if (cuisine) items.push(findLabel(cuisineOptions, cuisine))
    if (categoryChip) {
      const chip = CATEGORY_CHIPS.find((c) => c.id === categoryChip)
      if (chip) items.push(t(chip.labelKey))
    }
    if (priceRange) {
      const p = PRICE_OPTIONS.find((o) => o.value === priceRange)
      if (p) items.push(t(p.labelKey))
    }
    if (purpose) {
      const p = PURPOSE_OPTIONS.find((o) => o.value === purpose)
      if (p) items.push(p[locale])
    }
    if (offer) {
      const o = OFFER_OPTIONS.find((x) => x.value === offer)
      if (o) items.push(t(o.labelKey))
    }
    if (privateRoom) {
      const pr = PRIVATE_ROOM_OPTIONS.find((x) => x.value === privateRoom)
      if (pr) items.push(t(pr.labelKey))
    }
    if (meal) {
      const m = MEAL_OPTIONS.find((x) => x.value === meal)
      if (m) items.push(t(m.labelKey))
    }
    if (businessType) {
      const b = BUSINESS_TYPE_OPTIONS.find((x) => x.value === businessType)
      if (b) items.push(b[locale])
    }
    if (amenity) items.push(findLabel(amenityOptions, amenity))
    if (sort !== 'rating') {
      const s = SORT_OPTIONS.find((x) => x.value === sort)
      if (s) items.push(t(s.labelKey))
    }
    return items
  }, [amenity, amenityOptions, area, businessType, categoryChip, cuisine, cuisineOptions, districtOptions, locale, meal, offer, priceRange, privateRoom, purpose, sort, t])

  const clearFilters = () => {
    setArea('')
    setCuisine('')
    setCategoryChip('')
    setAmenity('')
    setPriceRange('')
    setPurpose('')
    setOffer('')
    setPrivateRoom('')
    setMeal('')
    setBusinessType('')
    setSort('rating')
  }

  const selectCategoryChip = (chipId: string) => {
    if (!chipId) {
      setCuisine('')
      setCategoryChip('')
      return
    }
    const chip = CATEGORY_CHIPS.find((c) => c.id === chipId)
    if (!chip) return
    if (chip.cuisineValue) {
      setCategoryChip('')
      setCuisine(chip.cuisineValue)
    } else {
      setCuisine('')
      setCategoryChip(chip.id)
    }
  }

  const retryLoad = () => setVenueReloadTick((v) => v + 1)

  return {
    query, setQuery,
    area, setArea,
    cuisine, setCuisine: (val: string) => { setCategoryChip(''); setCuisine(val) },
    categoryChip, selectCategoryChip,
    amenity, setAmenity,
    sort, setSort,
    priceRange, setPriceRange,
    purpose, setPurpose,
    offer, setOffer,
    privateRoom, setPrivateRoom,
    meal, setMeal,
    businessType, setBusinessType,
    advancedFiltersOpen, toggleAdvanced: () => setAdvancedFiltersOpen((v) => !v),
    facets, districtOptions, cuisineOptions, amenityOptions, filterLoadError,
    venuesData, filteredVenues, apiConnected, loadingVenues,
    activeFilters, clearFilters, retryLoad,
  }
}
