import type { RecommendationF3Fallback } from '@dinevina/shared'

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

const CUISINE_TO_F3_CATEGORY: Record<string, string> = {
  'Ẩm thực Việt': 'Món Việt',
  'Nhật Bản': 'Món Nhật',
  'Ẩm thực Chay': 'Món chay',
  'Hải sản': 'Hải sản',
  'Lẩu & Nướng': 'Lẩu',
  'Ẩm thực Âu': 'Ẩm thực Âu',
  'Dimsum & Hoa': 'Dimsum & Hoa',
}

const AMENITY_TO_F3: Record<string, string> = {
  'Chỗ đậu ô tô': 'Bãi đỗ xe',
  'Bàn ngoài trời': 'Sân vườn',
}

const SUPPORTED_AREAS = new Set([
  'Quận 1', 'Quận 3', 'Quận 5', 'Quận 7', 'Bình Thạnh', 'Phú Nhuận', 'Tân Bình', 'Thủ Đức',
])

export function buildF3FallbackState(filters: RecommendationF3Fallback) {
  let priceRange = 'Giá trung bình'
  if (filters.max_budget !== null && filters.max_budget <= 200000) priceRange = 'Dưới 200K'
  else if (filters.min_budget !== null && filters.min_budget >= 400000) priceRange = 'Trên 400K'
  else if (filters.min_budget !== null || filters.max_budget !== null) priceRange = '200K – 400K'

  const area = filters.district && SUPPORTED_AREAS.has(filters.district)
    ? filters.district
    : 'Tất cả khu vực'
  const category = filters.cuisine ? (CUISINE_TO_F3_CATEGORY[filters.cuisine] ?? 'Tất cả') : 'Tất cả'
  const q = filters.q || (filters.district && !SUPPORTED_AREAS.has(filters.district) ? filters.district : '')
  const mappedAmenity = filters.amenity ? (AMENITY_TO_F3[filters.amenity] ?? filters.amenity) : 'Tất cả tiện ích'

  return { q, area, category, priceRange, amenity: mappedAmenity, partySize: filters.party_size || 2 }
}
