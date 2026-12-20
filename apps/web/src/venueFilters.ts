import type { Venue } from '@dinevina/shared'

export const CUISINE_CATEGORIES = [
  'Món Việt',
  'Món Nhật',
  'Nướng',
  'Lẩu',
  'Hải sản',
  'Món chay',
  'Ẩm thực Âu',
  'Dimsum & Hoa',
]

export type VenueFilterState = {
  area: string
  category: string
  priceRange: string
  purpose: string
  offer: string
  privateRoom: string
  meal: string
  businessType: string
  serviceType: string
  amenity: string
}

export type ActiveFilterChip = {
  key: string
  label: string
}

function parseOperatingHoursRanges(openingHours: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = []
  for (const match of openingHours.matchAll(/(\d{1,2}):([0-5]\d)\s*[-–—]\s*(\d{1,2}):([0-5]\d)/g)) {
    const start = Number(match[1]) * 60 + Number(match[2])
    const rawEnd = Number(match[3]) * 60 + Number(match[4])
    const end = rawEnd <= start ? rawEnd + 24 * 60 : rawEnd
    ranges.push([start, end])
  }
  return ranges
}

function matchesMealSchedule(openingHours: string, meal: string): boolean {
  if (meal === 'Bữa ăn hàng ngày') return true
  const ranges = parseOperatingHoursRanges(openingHours)
  if (ranges.length === 0) return true
  if (meal === 'Bữa trưa') {
    return ranges.some(([start, end]) => start <= 13 * 60 + 30 && end >= 11 * 60 + 30)
  }
  if (meal === 'Bữa tối') {
    return ranges.some(([, end]) => end >= 18 * 60)
  }
  if (meal === 'Ăn khuya') {
    return ranges.some(([, end]) => end >= 22 * 60 + 30)
  }
  return true
}

export function filterDiscoveryVenues(venues: Venue[], state: VenueFilterState): Venue[] {
  return venues.filter((venue) => {
    const searchable = `${venue.description} ${venue.reason} ${venue.tags.join(' ')} ${venue.amenities.join(' ')} ${venue.cuisine}`.toLowerCase()
    const matchesPurpose = state.purpose === 'Phù hợp' || searchable.includes(state.purpose.toLowerCase())
    const promos = venue.activePromotions ?? []
    const matchesOffer =
      state.offer === 'Ưu đãi'
      || (state.offer === 'Có ưu đãi' && promos.length > 0)
      || (state.offer === 'Ưu đãi từ 15%' && promos.some((p) => p.discount_type === 'percent' && p.discount_value >= 15))
    const matchesPrivateRoom =
      state.privateRoom === 'Phòng riêng'
      || venue.amenities.some((a) => a.toLowerCase().includes('phòng riêng') || a.toLowerCase().includes('vip'))
    const matchesMeal = matchesMealSchedule(venue.hours, state.meal)
    const businessNeedle = state.businessType.toLowerCase()
    const matchesBusinessType =
      state.businessType === 'Loại hình kinh doanh'
      || (businessNeedle === 'sân vườn'
        ? searchable.includes('sân vườn') || searchable.includes('ngoài trời')
        : searchable.includes(businessNeedle))
    const matchesService =
      state.serviceType === 'Kiểu phục vụ'
      || state.serviceType === 'Phục vụ tại bàn'
      || searchable.includes(state.serviceType.toLowerCase())
    return (
      matchesPurpose
      && matchesOffer
      && matchesPrivateRoom
      && matchesMeal
      && matchesBusinessType
      && matchesService
    )
  })
}

export function buildActiveFilterChips(state: VenueFilterState): ActiveFilterChip[] {
  const candidates: Array<[string, string, string]> = [
    ['area', state.area, 'Tất cả khu vực'],
    ['category', state.category, 'Tất cả'],
    ['priceRange', state.priceRange, 'Giá trung bình'],
    ['purpose', state.purpose, 'Phù hợp'],
    ['offer', state.offer, 'Ưu đãi'],
    ['privateRoom', state.privateRoom, 'Phòng riêng'],
    ['meal', state.meal, 'Bữa ăn hàng ngày'],
    ['businessType', state.businessType, 'Loại hình kinh doanh'],
    ['serviceType', state.serviceType, 'Kiểu phục vụ'],
    ['amenity', state.amenity, 'Tất cả tiện ích'],
  ]
  return candidates
    .filter(([, value, defaultValue]) => value !== defaultValue)
    .map(([key, label]) => ({ key, label }))
}
