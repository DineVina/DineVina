import { DEFAULT_PAGE_SIZE } from '@dinevina/shared'
export const DEFAULT_AREA = 'Tất cả khu vực'
export const DEFAULT_CUISINE = 'Tất cả'
export const DEFAULT_PRICE_RANGE = 'Giá trung bình'
export const DEFAULT_OFFER = 'Ưu đãi'
export const DEFAULT_AMENITY = 'Tất cả tiện ích'
export const DEFAULT_SORT = 'rating'

export const PRICE_RANGE_OPTIONS = [
  DEFAULT_PRICE_RANGE,
  'Dưới 200K',
  '200K – 400K',
  'Trên 400K',
] as const

export const OFFER_OPTIONS = [
  { value: DEFAULT_OFFER, label: 'Ưu đãi' },
  { value: 'Có ưu đãi', label: 'Có ưu đãi' },
  { value: 'Ưu đãi từ 15%', label: 'Ưu đãi từ 15%' },
] as const

export const SORT_OPTIONS = [
  { value: 'rating', label: 'Đánh giá cao' },
  { value: 'price_asc', label: 'Giá thấp trước' },
  { value: 'price_desc', label: 'Giá cao trước' },
  { value: 'capacity', label: 'Sức chứa lớn' },
  { value: 'name', label: 'Tên A–Z' },
] as const

export type VenueFilterState = {
  area: string
  cuisine: string
  priceRange: string
  offer: string
  amenity: string
}

export type ActiveFilterChip = {
  key: string
  label: string
}

export function ensureOptionIncluded(
  options: string[],
  selected: string,
  defaultValue: string,
): string[] {
  if (!selected || selected === defaultValue || options.includes(selected)) {
    return options
  }
  return [selected, ...options]
}

export function buildVenueSearchParams({
  q,
  area,
  cuisine,
  priceRange,
  offer,
  amenity,
  sort,
  partySize,
  excludeVenueId,
  page,
  pageSize = DEFAULT_PAGE_SIZE,
}: {
  q: string
  area: string
  cuisine: string
  priceRange: string
  offer: string
  amenity: string
  sort: string
  partySize?: number
  excludeVenueId?: string
  page: number
  pageSize?: number
}): URLSearchParams {
  const params = new URLSearchParams()

  const trimmedQ = q.trim()
  if (trimmedQ) params.set('q', trimmedQ)
  if (area !== DEFAULT_AREA) params.set('district', area)
  if (cuisine !== DEFAULT_CUISINE) params.set('cuisine', cuisine)

  if (priceRange === 'Dưới 200K') params.set('max_budget', '200000')
  else if (priceRange === '200K – 400K') {
    params.set('min_budget', '200000')
    params.set('max_budget', '400000')
  } else if (priceRange === 'Trên 400K') params.set('min_budget', '400000')

  if (amenity !== DEFAULT_AMENITY) params.set('amenity', amenity)
  if (offer !== DEFAULT_OFFER) {
    params.set('offer', offer === 'Có ưu đãi' ? 'any' : 'percent_15')
  }
  params.set('sort', sort || DEFAULT_SORT)
  if (partySize) params.set('party_size', String(partySize))
  if (excludeVenueId) params.set('exclude_venue_id', excludeVenueId)
  params.set('exclude_demo', 'true')
  params.set('page', String(page))
  params.set('page_size', String(pageSize))

  return params
}

export function buildActiveFilterChips(state: VenueFilterState): ActiveFilterChip[] {
  const candidates: Array<[string, string, string]> = [
    ['area', state.area, DEFAULT_AREA],
    ['priceRange', state.priceRange, DEFAULT_PRICE_RANGE],
    ['cuisine', state.cuisine, DEFAULT_CUISINE],
    ['offer', state.offer, DEFAULT_OFFER],
    ['amenity', state.amenity, DEFAULT_AMENITY],
  ]
  return candidates
    .filter(([, value, defaultValue]) => value !== defaultValue)
    .map(([key, label]) => ({ key, label }))
}
