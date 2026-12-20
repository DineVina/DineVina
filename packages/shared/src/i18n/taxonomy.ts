import type { Locale } from './types'

type BilingualEntry = { vi: string; en: string; aliases: readonly string[] }

function norm(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi-VN')
}

function stripDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
}

const DISTRICT_ENTRIES: readonly BilingualEntry[] = [
  { vi: 'Quận 1', en: 'District 1', aliases: ['district_1', 'quận 1', 'quan 1', 'district 1', 'q1', 'q.1', 'd1'] },
  { vi: 'Quận 2', en: 'District 2', aliases: ['district_2', 'quận 2', 'quan 2', 'district 2', 'q2', 'q.2', 'd2'] },
  { vi: 'Quận 3', en: 'District 3', aliases: ['district_3', 'quận 3', 'quan 3', 'district 3', 'q3', 'q.3', 'd3'] },
  { vi: 'Quận 4', en: 'District 4', aliases: ['district_4', 'quận 4', 'quan 4', 'district 4', 'q4', 'q.4', 'd4'] },
  { vi: 'Quận 5', en: 'District 5', aliases: ['district_5', 'quận 5', 'quan 5', 'district 5', 'q5', 'q.5', 'd5'] },
  { vi: 'Quận 6', en: 'District 6', aliases: ['district_6', 'quận 6', 'quan 6', 'district 6', 'q6', 'q.6', 'd6'] },
  { vi: 'Quận 7', en: 'District 7', aliases: ['district_7', 'quận 7', 'quan 7', 'district 7', 'q7', 'q.7', 'd7'] },
  { vi: 'Quận 8', en: 'District 8', aliases: ['district_8', 'quận 8', 'quan 8', 'district 8', 'q8', 'q.8', 'd8'] },
  { vi: 'Quận 10', en: 'District 10', aliases: ['district_10', 'quận 10', 'quan 10', 'district 10', 'q10', 'q.10', 'd10'] },
  { vi: 'Quận 11', en: 'District 11', aliases: ['district_11', 'quận 11', 'quan 11', 'district 11', 'q11', 'q.11', 'd11'] },
  { vi: 'Quận 12', en: 'District 12', aliases: ['district_12', 'quận 12', 'quan 12', 'district 12', 'q12', 'q.12', 'd12'] },
  { vi: 'Bình Thạnh', en: 'Binh Thanh', aliases: ['binh_thanh', 'bình thạnh', 'binh thanh', 'quận bình thạnh', 'quan binh thanh', 'binh thanh district'] },
  { vi: 'Phú Nhuận', en: 'Phu Nhuan', aliases: ['phu_nhuan', 'phú nhuận', 'phu nhuan', 'quận phú nhuận', 'quan phu nhuan', 'phu nhuan district'] },
  { vi: 'Tân Bình', en: 'Tan Binh', aliases: ['tan_binh', 'tân bình', 'tan binh', 'quận tân bình', 'quan tan binh', 'tan binh district'] },
  { vi: 'Tân Phú', en: 'Tan Phu', aliases: ['tan_phu', 'tân phú', 'tan phu', 'quận tân phú', 'quan tan phu', 'tan phu district'] },
  { vi: 'Gò Vấp', en: 'Go Vap', aliases: ['go_vap', 'gò vấp', 'go vap', 'quận gò vấp', 'quan go vap', 'go vap district'] },
  { vi: 'Bình Tân', en: 'Binh Tan', aliases: ['binh_tan', 'bình tân', 'binh tan', 'quận bình tân', 'quan binh tan', 'binh tan district'] },
  { vi: 'Thủ Đức', en: 'Thu Duc', aliases: ['thu_duc', 'thủ đức', 'thu duc', 'quận thủ đức', 'quan thu duc', 'tp thủ đức', 'tp. thủ đức', 'tp thu duc', 'thu duc city'] },
]

const CUISINE_ENTRIES: readonly BilingualEntry[] = [
  { vi: 'Ẩm thực Việt', en: 'Vietnamese', aliases: ['vietnamese', 'ẩm thực việt', 'món việt'] },
  { vi: 'Nhật Bản', en: 'Japanese', aliases: ['japanese', 'nhật bản', 'món nhật'] },
  { vi: 'Dimsum & Hoa', en: 'Dimsum & Chinese', aliases: ['chinese_dimsum', 'dimsum & hoa', 'dimsum & chinese', 'dimsum', 'món hoa', 'chinese'] },
  { vi: 'Lẩu', en: 'Hotpot', aliases: ['hotpot', 'lẩu'] },
  { vi: 'Nướng', en: 'BBQ', aliases: ['bbq', 'nướng'] },
  { vi: 'Hải sản', en: 'Seafood', aliases: ['seafood', 'hải sản'] },
  { vi: 'Ẩm thực Chay', en: 'Vegetarian', aliases: ['vegetarian', 'ẩm thực chay', 'món chay', 'chay'] },
  { vi: 'Ẩm thực Âu', en: 'European', aliases: ['european', 'ẩm thực âu', 'món âu'] },
  { vi: 'Truyền thống', en: 'Traditional', aliases: ['traditional', 'truyền thống'] },
  { vi: 'Ẩm thực đường phố', en: 'Street Food', aliases: ['street_food', 'ẩm thực đường phố', 'street food'] },
  { vi: 'Fusion', en: 'Fusion', aliases: ['fusion'] },
]

const AMENITY_ENTRIES: readonly BilingualEntry[] = [
  { vi: 'Phòng riêng', en: 'Private Room', aliases: ['private_room', 'phòng riêng', 'private room', 'phòng vip', 'private vip room'] },
  { vi: 'Chỗ đậu ô tô', en: 'Parking', aliases: ['parking', 'chỗ đậu ô tô', 'bãi đỗ xe'] },
  { vi: 'Bàn ngoài trời', en: 'Outdoor Seating', aliases: ['outdoor_seating', 'bàn ngoài trời', 'outdoor seating', 'sân vườn'] },
  { vi: 'Ghế trẻ em', en: 'Kid Friendly', aliases: ['kid_friendly', 'ghế trẻ em', 'kid friendly'] },
  { vi: 'Có máy chiếu', en: 'Projector', aliases: ['projector', 'có máy chiếu', 'máy chiếu'] },
  { vi: 'Wi-Fi miễn phí', en: 'Free Wi-Fi', aliases: ['free_wifi', 'wi-fi miễn phí', 'free wi-fi', 'free wifi'] },
  { vi: 'Wi-Fi', en: 'Wi-Fi', aliases: ['wifi', 'wi-fi'] },
  { vi: 'Điều hòa', en: 'Air Conditioning', aliases: ['air_conditioning', 'điều hòa', 'máy lạnh', 'air conditioning'] },
  { vi: 'Tiếp cận xe lăn', en: 'Wheelchair Accessible', aliases: ['wheelchair_accessible', 'tiếp cận xe lăn', 'wheelchair accessible'] },
  { vi: 'Gần sông', en: 'Riverside', aliases: ['riverside', 'gần sông'] },
]

const OCCASION_ENTRIES: readonly BilingualEntry[] = [
  { vi: 'Gia đình', en: 'Family', aliases: ['gia đình', 'family'] },
  { vi: 'Sinh nhật', en: 'Birthday', aliases: ['sinh nhật', 'birthday'] },
  { vi: 'Hẹn hò', en: 'Date Night', aliases: ['hẹn hò', 'date', 'date night'] },
  { vi: 'Tiếp khách', en: 'Business Dining', aliases: ['tiếp khách', 'business', 'business dining'] },
  { vi: 'Đặt tiệc', en: 'Private Event', aliases: ['đặt tiệc', 'party', 'private event'] },
  { vi: 'Tiệc gia đình', en: 'Family Gathering', aliases: ['tiệc gia đình', 'family gathering'] },
  { vi: 'Họp mặt công ty', en: 'Company Gathering', aliases: ['họp mặt công ty', 'company gathering'] },
]

function buildMap(entries: readonly BilingualEntry[]): Map<string, BilingualEntry> {
  const map = new Map<string, BilingualEntry>()
  for (const entry of entries) {
    map.set(norm(entry.vi), entry)
    map.set(norm(entry.en), entry)
    for (const alias of entry.aliases) map.set(norm(alias), entry)
  }
  return map
}

const DISTRICT_MAP = buildMap(DISTRICT_ENTRIES)
const CUISINE_MAP = buildMap(CUISINE_ENTRIES)
const AMENITY_MAP = buildMap(AMENITY_ENTRIES)
const OCCASION_MAP = buildMap(OCCASION_ENTRIES)

function lookupLabel(map: Map<string, BilingualEntry>, raw: string, locale: Locale): string | null {
  const hit = map.get(norm(raw))
  return hit ? hit[locale] : null
}

export function localizeDistrict(raw: string, locale: Locale): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  const hit = lookupLabel(DISTRICT_MAP, trimmed, locale)
  if (hit) return hit
  if (locale === 'en') {
    const districtMatch = trimmed.match(/^Quận\s+(\d+)$/i)
    if (districtMatch) return `District ${districtMatch[1]}`
  }
  return trimmed
}

export function localizeAdminSegment(raw: string, locale: Locale): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  const district = lookupLabel(DISTRICT_MAP, trimmed, locale)
  if (district) return district

  const lower = trimmed.toLocaleLowerCase('vi-VN')
  if (['tp. hồ chí minh', 'tp hồ chí minh', 'thành phố hồ chí minh', 'ho chi minh city', 'hcmc'].includes(lower)) {
    return locale === 'en' ? 'Ho Chi Minh City' : 'TP. Hồ Chí Minh'
  }
  if (locale === 'en') {
    const wardPrefix = trimmed.match(/^(?:Phường|P\.)\s+(.+)$/i)
    if (wardPrefix) {
      const name = wardPrefix[1].trim()
      return /^\d+$/.test(name) ? `Ward ${name}` : `${stripDiacritics(name)} Ward`
    }
    const districtNum = trimmed.match(/^(?:Quận|Q\.)\s+(\d+)$/i)
    if (districtNum) return `District ${districtNum[1]}`
    const cityPrefix = trimmed.match(/^(?:Thành phố|TP\.?)\s+(.+)$/i)
    if (cityPrefix) return `${stripDiacritics(cityPrefix[1].trim())} City`
  }
  if (locale === 'vi') {
    const wardEn = trimmed.match(/^Ward\s+(\d+)$/i)
    if (wardEn) return `Phường ${wardEn[1]}`
    const districtEn = trimmed.match(/^District\s+(\d+)$/i)
    if (districtEn) return `Quận ${districtEn[1]}`
  }
  return trimmed
}

/** Localizes only recognized administrative divisions in comma-separated addresses. */
export function localizeAddress(raw: string, locale: Locale): string {
  if (!raw) return raw
  return raw
    .split(',')
    .map((part) => localizeAdminSegment(part, locale))
    .join(', ')
}

export function localizeCuisine(raw: string, locale: Locale): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  const whole = lookupLabel(CUISINE_MAP, trimmed, locale)
  if (whole) return whole
  if (/[,&/]/.test(trimmed)) {
    return trimmed
      .split(/(\s*(?:,|&|\/)\s*)/)
      .map((token) => (/^\s*(?:,|&|\/)\s*$/.test(token) ? token : lookupLabel(CUISINE_MAP, token, locale) ?? token))
      .join('')
  }
  return trimmed
}

export function localizeAmenity(raw: string, locale: Locale): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  return lookupLabel(AMENITY_MAP, trimmed, locale) ?? trimmed
}

export function localizeOccasion(raw: string, locale: Locale): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  return lookupLabel(OCCASION_MAP, trimmed, locale) ?? trimmed
}

export function localizeVenueTag(tag: string, locale: Locale): string {
  const capacityMatch = tag.trim().match(/^Sức chứa\s+(\d+)\s+khách$/i)
  if (capacityMatch) {
    return locale === 'en' ? `Capacity ${capacityMatch[1]} guests` : `Sức chứa ${capacityMatch[1]} khách`
  }
  return localizeAmenity(tag, locale)
}

export function localizePriceRange(raw: string, locale: Locale): string {
  if (locale === 'vi' || !raw) return raw
  return raw
    .replace(/\/người/gi, '/person')
    .replace(/(\d)\.(\d{3})\.(\d{3})đ/g, '$1,$2,$3 VND')
    .replace(/(\d)\.(\d{3})đ/g, '$1,$2 VND')
    .replace(/(\d)đ\b/g, '$1 VND')
}

export function formatCurrencyVnd(amount: number, locale: Locale): string {
  const formatted = amount.toLocaleString(locale === 'en' ? 'en-US' : 'vi-VN')
  return locale === 'en' ? `${formatted} VND` : `${formatted}đ`
}
