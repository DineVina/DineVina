export type Locale = 'vi' | 'en'

export type FilterOptionItem = {
  value: string
  label_vi: string
  label_en: string
  aliases: string[]
}

export type FilterOptionsResponse = {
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

export function pickOptionLabel(option: FilterOptionItem, locale: Locale): string {
  if (locale === 'en') return option.label_en || option.label_vi || option.value
  return option.label_vi || option.label_en || option.value
}
