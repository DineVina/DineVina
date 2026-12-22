import type { PublicPromotion } from './promotion'

export type DishItem = {
  id: string
  venue_id?: string
  category_name: string
  name: string
  description: string
  price_vnd: number
  image_url?: string
  dietary_tags?: string[]
  is_available: boolean
  is_signature?: boolean
}

export type MenuCategory = {
  category_name: string
  dishes: DishItem[]
}

export type Venue = {
  id: string | number
  slug?: string
  name: string
  area: string
  cuisine: string
  price: string
  minBudgetVnd?: number
  maxBudgetVnd?: number
  maxCapacity?: number
  rating: number
  reviews: number
  deal: string
  image: string
  tags: string[]
  reason: string
  address: string
  hours: string
  phone: string
  amenities: string[]
  description: string
  sampleLabel?: string
  cancellationPolicy?: string
  dishes?: DishItem[]
  menuCategories?: MenuCategory[]
  activePromotions?: PublicPromotion[]
}

export type ApiVenueSummary = {
  id: string
  slug: string
  name: string
  tagline: string
  description: string
  address: string
  district: string
  city: string
  cuisine: string
  price_range: string
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  rating: number
  review_count: number
  cover_image: string
  amenities: string[]
  opening_hours: string
  status: string
  is_sample: boolean
  sample_label: string
  signature_dishes_preview: string[]
  active_promotions?: PublicPromotion[]
  has_deal?: boolean
  deal_label?: string
  max_discount_percent?: number
}

export type FilterOptionItem = {
  value: string
  label_vi: string
  label_en: string
  aliases: string[]
}

export type AvailableFilters = {
  districts: string[]
  cuisines: string[]
  amenities: string[]
  district_options: FilterOptionItem[]
  cuisine_options: FilterOptionItem[]
  amenity_options: FilterOptionItem[]
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  total_approved_venues: number
}

export type ApiVenueListResponse = {
  total: number
  page: number
  page_size: number
  items: ApiVenueSummary[]
  available_filters?: AvailableFilters
}

export type ApiVenueDetail = ApiVenueSummary & {
  contact_phone: string
  cancellation_policy: string
  dishes: DishItem[]
  menu_categories?: MenuCategory[]
}

export type UserRole = 'customer' | 'partner' | 'admin'

export type EventRequest = {
  id: number
  venueName: string
  occasion: string
  date: string
  guests: string
  budget: string
  needs: string
  status: 'Đã gửi' | 'Cần làm rõ' | 'Đã gửi đề xuất' | 'Đã chấp nhận'
  messages: string[]
}

export type NotificationItem = {
  id: number
  title: string
  message: string
  read: boolean
}

export const fallbackVenues: Venue[] = [
  { id: 1, name: 'Bếp Nhà An', area: 'Quận 1', cuisine: 'Món Việt', price: '180K – 350K', minBudgetVnd: 180000, maxBudgetVnd: 350000, maxCapacity: 80, rating: 4.9, reviews: 326, deal: 'Giảm 20%', image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=900&q=85', tags: ['Phòng riêng', 'Đặt tiệc'], reason: 'Phù hợp nhóm 8–20 khách, có phòng riêng yên tĩnh.', address: '42 Nguyễn Huệ, Bến Nghé, Quận 1', hours: '10:00 – 22:30', phone: '028 3822 1688', amenities: ['Phòng riêng', 'Bãi đỗ xe', 'Ghế trẻ em', 'Xuất hóa đơn'], description: 'Không gian Việt đương đại với thực đơn vùng miền được chăm chút từ nguyên liệu địa phương.' },
  { id: 2, name: 'Sora Sushi Dining', area: 'Quận 3', cuisine: 'Món Nhật', price: '350K – 650K', minBudgetVnd: 350000, maxBudgetVnd: 650000, maxCapacity: 60, rating: 4.8, reviews: 184, deal: 'Tặng món', image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=900&q=85', tags: ['Hẹn hò', 'Omakase'], reason: 'Không gian riêng tư, thực đơn theo mùa và quầy mở.', address: '18 Võ Văn Tần, Phường 6, Quận 3', hours: '11:00 – 14:00 · 17:30 – 22:30', phone: '028 3930 8899', amenities: ['Quầy sushi', 'Phòng riêng', 'Bãi đỗ xe'], description: 'Trải nghiệm sushi theo mùa trong không gian tối giản, phù hợp hẹn hò và tiếp khách.' },
  { id: 3, name: 'Lửa & Khói Rooftop', area: 'Bình Thạnh', cuisine: 'Nướng', price: '250K – 450K', minBudgetVnd: 250000, maxBudgetVnd: 450000, maxCapacity: 120, rating: 4.7, reviews: 241, deal: 'Giảm 15%', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=85', tags: ['Rooftop', 'Sinh nhật'], reason: 'View thành phố, hợp tiệc sinh nhật và nhóm bạn trẻ.', address: '92 Nguyễn Hữu Cảnh, Bình Thạnh', hours: '17:00 – 23:30', phone: '028 3512 6688', amenities: ['Rooftop', 'Trang trí tiệc', 'Âm nhạc', 'Bãi đỗ xe'], description: 'Bếp nướng lửa mở trên tầng thượng với tầm nhìn thành phố và thực đơn chia sẻ.' },
  { id: 4, name: 'Vườn Quê Saigon', area: 'Quận 7', cuisine: 'Món Việt', price: '200K – 400K', minBudgetVnd: 200000, maxBudgetVnd: 400000, maxCapacity: 100, rating: 4.8, reviews: 412, deal: 'Giảm 10%', image: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=85', tags: ['Sân vườn', 'Gia đình'], reason: 'Không gian xanh, có khu vui chơi nhỏ và ghế trẻ em.', address: '35 Nguyễn Thị Thập, Tân Phú, Quận 7', hours: '09:30 – 22:00', phone: '028 3775 2233', amenities: ['Sân vườn', 'Khu trẻ em', 'Ghế trẻ em', 'Bãi đỗ xe'], description: 'Nhà hàng sân vườn thoáng đãng dành cho các buổi sum họp gia đình.' },
  { id: 5, name: 'Maison de Mer', area: 'Thủ Đức', cuisine: 'Hải sản', price: '400K – 800K', minBudgetVnd: 400000, maxBudgetVnd: 800000, maxCapacity: 90, rating: 4.9, reviews: 156, deal: 'Set từ 599K', image: 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=900&q=85', tags: ['Tiếp khách', 'Phòng VIP'], reason: 'Hải sản theo ngày, phòng VIP có màn hình trình chiếu.', address: '12 Trần Não, An Khánh, Thủ Đức', hours: '10:30 – 23:00', phone: '028 3740 7788', amenities: ['Phòng VIP', 'Màn hình', 'Hầm rượu', 'Bãi đỗ xe'], description: 'Hải sản tươi theo ngày cùng phòng VIP được thiết kế cho tiếp khách và sự kiện.' },
  { id: 6, name: 'Mộc Chay Garden', area: 'Phú Nhuận', cuisine: 'Món chay', price: '120K – 280K', minBudgetVnd: 120000, maxBudgetVnd: 280000, maxCapacity: 70, rating: 4.7, reviews: 298, deal: 'Giảm 12%', image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=85', tags: ['Yên tĩnh', 'Healthy'], reason: 'Thực đơn nhẹ nhàng, nhiều lựa chọn thuần chay.', address: '54 Hoa Lan, Phường 2, Phú Nhuận', hours: '07:00 – 21:30', phone: '028 3517 9090', amenities: ['Thuần chay', 'Sân vườn', 'Yên tĩnh', 'Take-away'], description: 'Không gian xanh yên tĩnh với thực đơn thuần chay cân bằng và nguyên liệu hữu cơ.' },
]

/** Ảnh dùng khi quán chưa có cover_image; web khách thay bằng ảnh theo ẩm thực (apps/web/src/venueCover.ts). */
export const DEFAULT_VENUE_COVER = 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=85'

export function mapSummaryToVenue(item: ApiVenueSummary): Venue {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    area: item.district,
    cuisine: item.cuisine,
    price: item.price_range,
    minBudgetVnd: item.min_budget_vnd,
    maxBudgetVnd: item.max_budget_vnd,
    maxCapacity: item.max_capacity,
    rating: item.rating,
    reviews: item.review_count,
    deal:
      item.deal_label
      || item.active_promotions?.find((p) => p.kind === 'promotion' && p.discount_label)?.discount_label
      || '',
    image: item.cover_image || DEFAULT_VENUE_COVER,
    tags: [
      ...item.amenities.slice(0, 2),
      item.max_capacity ? `Sức chứa ${item.max_capacity} khách` : '',
    ].filter(Boolean),
    reason: item.tagline || (item.signature_dishes_preview.length > 0 ? `Món nổi bật: ${item.signature_dishes_preview.join(', ')}` : item.description),
    address: `${item.address}, ${item.district}`,
    hours: item.opening_hours,
    phone: 'Xem chi tiết liên hệ',
    amenities: item.amenities,
    description: item.description,
    activePromotions: item.active_promotions ?? [],
  }
}

export const categories: Array<[string, string]> = [
  ['🍲', 'Lẩu'], ['🥩', 'Nướng'], ['🍣', 'Món Nhật'], ['🦐', 'Hải sản'],
  ['🥗', 'Món chay'], ['🎉', 'Đặt tiệc'], ['👨‍👩‍👧', 'Gia đình'],
]

export const teamMembers = [
  { initials: 'HP', name: 'Hoàng Cao Phong', role: 'Scrum Master · MLOps Engineer', studentId: '24127486', leader: true },
  { initials: 'MN', name: 'Võ Mỹ Ngọc', role: 'Product Owner · Frontend Engineer', studentId: '24127294', leader: false },
  { initials: 'TN', name: 'Lương Thiện Nhân', role: 'Data Engineer', studentId: '24127475', leader: false },
  { initials: 'TK', name: 'Nguyễn Trung Kiên', role: 'Backend Engineer', studentId: '24127068', leader: false },
  { initials: 'KD', name: 'Trương Khánh Duy', role: 'AI Engineer', studentId: '24127160', leader: false },
]
