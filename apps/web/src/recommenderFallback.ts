import type { FilterOptionsResponse, RecommendationF3Fallback } from '@dinevina/shared'
import { matchOptionValue } from './discoveryConstants'
import type { PriceValue } from './discoveryConstants'

export const BUDGET_PRESETS = [
  { id: 'all', labelKey: 'rec.budgetAll', min: undefined, max: undefined },
  { id: 'under200', labelKey: 'rec.budgetUnder200', min: undefined, max: 200000 },
  { id: '200to400', labelKey: 'rec.budget200to400', min: 200000, max: 400000 },
  { id: '400to600', labelKey: 'rec.budget400to600', min: 400000, max: 600000 },
  { id: 'over400', labelKey: 'rec.budgetOver400', min: 400000, max: undefined },
] as const

export const QUICK_PROMPTS_BY_LOCALE = {
  vi: [
    'Tối 19:00 ăn tối gia đình 4 người ở Quận 1 tầm 300k có phòng riêng',
    'Sinh nhật 10 người lúc 19:00 ở Quận 3 ăn lẩu có phòng riêng',
    'Tìm quán có Phở bò Wagyu ở Quận 1 cho 4 khách lúc 19:00',
  ],
  en: [
    'Tonight 19:00 family dinner for 4 in District 1 around 300k with private room',
    'Birthday for 10 at 19:00 in District 3 hotpot with private room',
    'Find a place serving Phở bò Wagyu in District 1 for 4 guests at 19:00',
  ],
} as const

export const DEFAULT_DISTRICTS = [
  'Bình Thạnh', 'Phú Nhuận', 'Quận 1', 'Quận 3', 'Quận 5', 'Quận 7', 'Thủ Đức', 'Tân Bình',
]
export const DEFAULT_CUISINES = [
  'Ẩm thực Việt', 'Lẩu', 'Nướng', 'Hải sản', 'Nhật Bản', 'Ẩm thực Chay', 'Ẩm thực Âu', 'Dimsum & Hoa',
]
export const DEFAULT_OCCASIONS = ['Gia đình', 'Sinh nhật', 'Hẹn hò', 'Tiếp khách', 'Đặt tiệc']
export const DEFAULT_AMENITIES = [
  'Phòng riêng', 'Chỗ đậu ô tô', 'Bàn ngoài trời', 'Ghế trẻ em', 'Có máy chiếu',
]

export function buildF3FallbackState(
  filters: RecommendationF3Fallback,
  facets: FilterOptionsResponse | null,
) {
  let priceRange: PriceValue = ''
  if (filters.max_budget !== null && filters.max_budget <= 200000) priceRange = 'under200'
  else if (filters.min_budget !== null && filters.min_budget >= 400000) priceRange = 'over400'
  else if (filters.min_budget !== null || filters.max_budget !== null) priceRange = '200to400'

  const districtOpts = facets?.district_options ?? []
  const cuisineOpts = facets?.cuisine_options ?? []
  const amenityOpts = facets?.amenity_options ?? []

  const rawDistrict = filters.district
  const area = rawDistrict
    ? (districtOpts.length > 0 ? matchOptionValue(rawDistrict, districtOpts) : rawDistrict)
    : ''
  const matchedDistrictInList = !rawDistrict || districtOpts.length === 0 || districtOpts.some((opt) => opt.value === area)

  const cuisine = filters.cuisine
    ? (cuisineOpts.length > 0 ? matchOptionValue(filters.cuisine, cuisineOpts) : filters.cuisine)
    : ''
  const amenity = filters.amenity
    ? (amenityOpts.length > 0 ? matchOptionValue(filters.amenity, amenityOpts) : filters.amenity)
    : ''

  const q = filters.q || (!matchedDistrictInList && rawDistrict ? rawDistrict : '')

  return {
    q,
    area: matchedDistrictInList ? area : '',
    cuisine,
    priceRange,
    amenity,
    partySize: filters.party_size || 2,
  }
}
