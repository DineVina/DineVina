import type { FilterOptionItem } from '@dinevina/shared'
import type { MessageKey } from './i18n'

export type SortValue = 'rating' | 'price_asc' | 'price_desc' | 'capacity' | 'name'
export type PriceValue = '' | 'under200' | '200to400' | 'over400'
export type OfferValue = '' | 'has_deal' | 'discount_15'
export type PrivateRoomValue = '' | 'yes'
export type MealValue = '' | 'lunch' | 'dinner' | 'late'

export const PRICE_OPTIONS: Array<{ value: PriceValue; labelKey: MessageKey }> = [
  { value: '', labelKey: 'filter.priceDefault' },
  { value: 'under200', labelKey: 'filter.priceUnder200' },
  { value: '200to400', labelKey: 'filter.price200to400' },
  { value: 'over400', labelKey: 'filter.priceOver400' },
]

export const OFFER_OPTIONS: Array<{ value: OfferValue; labelKey: MessageKey }> = [
  { value: '', labelKey: 'filter.offerDefault' },
  { value: 'has_deal', labelKey: 'filter.offerHas' },
  { value: 'discount_15', labelKey: 'filter.offer15' },
]

export const PRIVATE_ROOM_OPTIONS: Array<{ value: PrivateRoomValue; labelKey: MessageKey }> = [
  { value: '', labelKey: 'filter.privateRoomDefault' },
  { value: 'yes', labelKey: 'filter.privateRoomYes' },
]

export const MEAL_OPTIONS: Array<{ value: MealValue; labelKey: MessageKey }> = [
  { value: '', labelKey: 'filter.mealDefault' },
  { value: 'lunch', labelKey: 'filter.mealLunch' },
  { value: 'dinner', labelKey: 'filter.mealDinner' },
  { value: 'late', labelKey: 'filter.mealLate' },
]

export const SORT_OPTIONS: Array<{ value: SortValue; labelKey: MessageKey }> = [
  { value: 'rating', labelKey: 'filter.sortRating' },
  { value: 'price_asc', labelKey: 'filter.sortPriceAsc' },
  { value: 'price_desc', labelKey: 'filter.sortPriceDesc' },
  { value: 'capacity', labelKey: 'filter.sortCapacity' },
  { value: 'name', labelKey: 'filter.sortName' },
]

export const PURPOSE_OPTIONS: Array<{ value: string; vi: string; en: string; needles: string[] }> = [
  { value: 'gia_dinh', vi: 'Gia đình', en: 'Family', needles: ['gia đình', 'family', 'kid friendly', 'ghế trẻ em'] },
  { value: 'hen_ho', vi: 'Hẹn hò', en: 'Date Night', needles: ['hẹn hò', 'date', 'lãng mạn', 'ấm cúng'] },
  { value: 'dat_tiec', vi: 'Đặt tiệc', en: 'Private Event', needles: ['tiệc', 'event', 'phòng riêng', 'private room'] },
  { value: 'tiep_khach', vi: 'Tiếp khách', en: 'Business Dining', needles: ['tiếp khách', 'business', 'phòng riêng', 'private room', 'vip'] },
  { value: 'sinh_nhat', vi: 'Sinh nhật', en: 'Birthday', needles: ['sinh nhật', 'birthday'] },
  { value: 'san_vuon', vi: 'Sân vườn', en: 'Garden / Outdoor', needles: ['sân vườn', 'bàn ngoài trời', 'outdoor seating', 'garden'] },
]

export const BUSINESS_TYPE_OPTIONS: Array<{ value: string; vi: string; en: string; needles: string[] }> = [
  { value: 'rooftop', vi: 'Rooftop', en: 'Rooftop', needles: ['rooftop', 'tầng thượng'] },
  { value: 'san_vuon', vi: 'Sân vườn', en: 'Garden / Outdoor', needles: ['sân vườn', 'bàn ngoài trời', 'outdoor seating', 'garden'] },
  { value: 'mon_chay', vi: 'Món chay', en: 'Vegetarian', needles: ['chay', 'vegetarian', 'vegan'] },
  { value: 'phong_vip', vi: 'Phòng VIP', en: 'Private VIP', needles: ['phòng riêng', 'private room', 'vip'] },
]

export const CATEGORY_CHIPS: Array<{
  id: string
  icon: string
  labelKey: MessageKey
  cuisineValue?: string
  keyword?: string
}> = [
  { id: 'hotpot', icon: '🍲', labelKey: 'filter.catHotpot', cuisineValue: 'hotpot' },
  { id: 'bbq', icon: '🥩', labelKey: 'filter.catBbq', cuisineValue: 'bbq' },
  { id: 'japanese', icon: '🍣', labelKey: 'filter.catJapanese', cuisineValue: 'japanese' },
  { id: 'seafood', icon: '🦐', labelKey: 'filter.catSeafood', cuisineValue: 'seafood' },
  { id: 'vegetarian', icon: '🥗', labelKey: 'filter.catVegetarian', cuisineValue: 'vegetarian' },
  { id: 'party', icon: '🎉', labelKey: 'filter.catParty', keyword: 'tiệc' },
  { id: 'family', icon: '👨‍👩‍👧', labelKey: 'filter.catFamily', keyword: 'gia đình' },
]

export function matchOptionValue(
  raw: string | null | undefined,
  options: FilterOptionItem[],
): string {
  if (!raw) return ''
  const target = raw.trim().toLocaleLowerCase('vi-VN')
  if (!target) return ''
  const hit = options.find((opt) =>
    opt.value.toLocaleLowerCase('vi-VN') === target
    || opt.label_vi.toLocaleLowerCase('vi-VN') === target
    || opt.label_en.toLocaleLowerCase('vi-VN') === target
    || opt.aliases.some((alias) => alias.toLocaleLowerCase('vi-VN') === target),
  )
  return hit ? hit.value : raw.trim()
}
