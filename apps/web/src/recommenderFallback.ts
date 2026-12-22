import type { AvailableFilters, FilterOptionItem, RecommendationF3Fallback } from '@dinevina/shared'
import { DEFAULT_AMENITY, DEFAULT_AREA, DEFAULT_CUISINE, DEFAULT_PRICE_RANGE } from './venueFilters'

export const BUDGET_PRESETS = [
  { id: 'all', label: 'Mọi mức ngân sách', min: undefined, max: undefined },
  { id: 'under200', label: 'Dưới 200K / khách', min: undefined, max: 200000 },
  { id: '200to400', label: '200K – 400K / khách', min: 200000, max: 400000 },
  { id: '400to600', label: '400K – 600K / khách', min: 400000, max: 600000 },
  { id: 'over400', label: 'Trên 400K / khách', min: 400000, max: undefined },
]

export const QUICK_PROMPTS = [
  'Tối 19:00 ăn tối gia đình 4 người ở Quận 1 tầm 300k có phòng riêng',
  'Sinh nhật 10 người lúc 19:00 ở Quận 3 ăn lẩu có phòng riêng',
  'Tìm quán có Phở bò Wagyu ở Quận 1 cho 4 khách lúc 19:00',
]

export const DEFAULT_DISTRICTS = [
  'Bình Thạnh', 'Phú Nhuận', 'Quận 1', 'Quận 3', 'Quận 5', 'Quận 7', 'Thủ Đức', 'Tân Bình',
]
export const DEFAULT_CUISINES = [
  'Ẩm thực Việt', 'Lẩu & Nướng', 'Hải sản', 'Nhật Bản', 'Ẩm thực Chay', 'Ẩm thực Âu', 'Dimsum & Hoa',
]
export const DEFAULT_OCCASIONS = ['Gia đình', 'Sinh nhật', 'Hẹn hò', 'Tiếp khách', 'Đặt tiệc']
export const DEFAULT_AMENITIES = [
  'Phòng riêng', 'Chỗ đậu ô tô', 'Bàn ngoài trời', 'Ghế trẻ em', 'Có máy chiếu',
]

function resolveFacetLabel(
  raw: string | null | undefined,
  options: FilterOptionItem[] | undefined,
  fallback: string,
): string {
  const trimmed = raw?.trim()
  if (!trimmed) return fallback
  if (options && options.length > 0) {
    const needle = trimmed.toLowerCase()
    const matched = options.find(
      (opt) =>
        opt.label_vi.toLowerCase() === needle
        || opt.label_en.toLowerCase() === needle
        || opt.value.toLowerCase() === needle
        || opt.aliases.some((alias) => alias.toLowerCase() === needle),
    )
    if (matched) return matched.label_vi
  }
  return trimmed
}

export function buildF3FallbackState(
  filters: RecommendationF3Fallback,
  availableFilters?: AvailableFilters | null,
) {
  let priceRange = DEFAULT_PRICE_RANGE
  if (filters.max_budget !== null && filters.max_budget <= 200000) priceRange = 'Dưới 200K'
  else if (filters.min_budget !== null && filters.min_budget >= 400000) priceRange = 'Trên 400K'
  else if (filters.min_budget !== null || filters.max_budget !== null) priceRange = '200K – 400K'

  const area = resolveFacetLabel(
    filters.district,
    availableFilters?.district_options,
    DEFAULT_AREA,
  )

  let cuisine = DEFAULT_CUISINE
  if (filters.cuisine) {
    const resolvedCuisine = resolveFacetLabel(
      filters.cuisine,
      availableFilters?.cuisine_options,
      DEFAULT_CUISINE,
    )
    if (
      filters.cuisine === 'Lẩu & Nướng'
      && resolvedCuisine === 'Lẩu & Nướng'
      && availableFilters?.cuisines?.includes('Lẩu')
    ) {
      cuisine = 'Lẩu'
    } else {
      cuisine = resolvedCuisine
    }
  }

  const amenity = resolveFacetLabel(
    filters.amenity,
    availableFilters?.amenity_options,
    DEFAULT_AMENITY,
  )

  return {
    q: filters.q || '',
    area,
    cuisine,
    priceRange,
    amenity,
    partySize: filters.party_size || 2,
  }
}
