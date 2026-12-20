import { pickOptionLabel } from '@dinevina/shared'
import type { FilterOptionItem } from '@dinevina/shared'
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

export default function DiscoveryFilters({
  area,
  priceRange,
  cuisine,
  categoryChip,
  purpose,
  offer,
  privateRoom,
  meal,
  businessType,
  amenity,
  sort,
  districtOptions,
  cuisineOptions,
  amenityOptions,
  filterLoadError,
  advancedFiltersOpen,
  activeFilters,
  onAreaChange,
  onPriceRangeChange,
  onCuisineChange,
  onCategoryChipChange,
  onPurposeChange,
  onOfferChange,
  onPrivateRoomChange,
  onMealChange,
  onBusinessTypeChange,
  onAmenityChange,
  onSortChange,
  onToggleAdvanced,
  onClearFilters,
}: {
  area: string
  priceRange: PriceValue
  cuisine: string
  categoryChip: string
  purpose: string
  offer: OfferValue
  privateRoom: PrivateRoomValue
  meal: MealValue
  businessType: string
  amenity: string
  sort: SortValue
  districtOptions: FilterOptionItem[]
  cuisineOptions: FilterOptionItem[]
  amenityOptions: FilterOptionItem[]
  filterLoadError: boolean
  advancedFiltersOpen: boolean
  activeFilters: string[]
  onAreaChange: (value: string) => void
  onPriceRangeChange: (value: PriceValue) => void
  onCuisineChange: (value: string) => void
  onCategoryChipChange: (chipId: string) => void
  onPurposeChange: (value: string) => void
  onOfferChange: (value: OfferValue) => void
  onPrivateRoomChange: (value: PrivateRoomValue) => void
  onMealChange: (value: MealValue) => void
  onBusinessTypeChange: (value: string) => void
  onAmenityChange: (value: string) => void
  onSortChange: (value: SortValue) => void
  onToggleAdvanced: () => void
  onClearFilters: () => void
}) {
  const { locale, t } = useT()

  return (
    <>
      <section className="top-filter-section content-width" aria-label={t('filter.sectionLabel')}>
        <div className="pasgo-filter-shell" aria-label={t('filter.shellLabel')}>
          <div className="pasgo-filter-bar">
            <label>
              <span aria-hidden="true">⌖</span>
              <select aria-label={t('filter.area')} value={area} onChange={(event) => onAreaChange(event.target.value)}>
                <option value="">{t('filter.allAreas')}</option>
                {districtOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{pickOptionLabel(opt, locale)}</option>
                ))}
              </select>
            </label>
            <label>
              <span aria-hidden="true">₫</span>
              <select aria-label={t('filter.price')} value={priceRange} onChange={(event) => onPriceRangeChange(event.target.value as PriceValue)}>
                {PRICE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                ))}
              </select>
            </label>
            <label>
              <span aria-hidden="true">♨</span>
              <select aria-label={t('filter.cuisine')} value={cuisine} onChange={(event) => onCuisineChange(event.target.value)}>
                <option value="">{t('filter.allCuisines')}</option>
                {cuisineOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{pickOptionLabel(opt, locale)}</option>
                ))}
              </select>
            </label>
            <label>
              <span aria-hidden="true">◎</span>
              <select aria-label={t('filter.purpose')} value={purpose} onChange={(event) => onPurposeChange(event.target.value)}>
                <option value="">{t('filter.purposeDefault')}</option>
                {PURPOSE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt[locale]}</option>
                ))}
              </select>
            </label>
            <label>
              <span aria-hidden="true">%</span>
              <select aria-label={t('filter.offer')} value={offer} onChange={(event) => onOfferChange(event.target.value as OfferValue)}>
                {OFFER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                ))}
              </select>
            </label>
            <label>
              <span aria-hidden="true">▣</span>
              <select aria-label={t('filter.privateRoom')} value={privateRoom} onChange={(event) => onPrivateRoomChange(event.target.value as PrivateRoomValue)}>
                {PRIVATE_ROOM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                ))}
              </select>
            </label>
            <button type="button" aria-expanded={advancedFiltersOpen} className={advancedFiltersOpen ? 'active' : ''} onClick={onToggleAdvanced}>
              {`☷ ${t('filter.moreFilters')} `}<span aria-hidden="true">{advancedFiltersOpen ? '−' : '+'}</span>
            </button>
          </div>
          {advancedFiltersOpen && (
            <div className="advanced-filter-panel">
              <label>
                {t('filter.meal')}
                <select value={meal} onChange={(event) => onMealChange(event.target.value as MealValue)}>
                  {MEAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('filter.businessType')}
                <select value={businessType} onChange={(event) => onBusinessTypeChange(event.target.value)}>
                  <option value="">{t('filter.businessTypeDefault')}</option>
                  {BUSINESS_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt[locale]}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('filter.amenity')}
                <select value={amenity} onChange={(event) => onAmenityChange(event.target.value)}>
                  <option value="">{t('filter.allAmenities')}</option>
                  {amenityOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{pickOptionLabel(opt, locale)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t('filter.sort')}
                <select value={sort} onChange={(event) => onSortChange(event.target.value as SortValue)}>
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{t(opt.labelKey)}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {filterLoadError && (
            <div className="active-filter-row" role="alert">
              <span>{t('filter.loadError')}</span>
            </div>
          )}
          {activeFilters.length > 0 && (
            <div className="active-filter-row">
              <span>{t('filter.activeLabel')}</span>
              {activeFilters.map((item) => <b key={item}>{item}</b>)}
              <button type="button" onClick={onClearFilters}>{t('filter.clearAll')}</button>
            </div>
          )}
        </div>
      </section>

      <section className="category-section" aria-label={t('filter.categoriesLabel')}>
        <button
          type="button"
          className={`category-item ${!cuisine && !categoryChip ? 'active' : ''}`}
          onClick={() => onCategoryChipChange('')}
        >
          <span aria-hidden="true">✦</span><b>{t('filter.catAll')}</b>
        </button>
        {CATEGORY_CHIPS.map((chip) => {
          const isActive = chip.cuisineValue ? cuisine === chip.cuisineValue : categoryChip === chip.id
          return (
            <button
              type="button"
              key={chip.id}
              className={`category-item ${isActive ? 'active' : ''}`}
              onClick={() => onCategoryChipChange(chip.id)}
            >
              <span aria-hidden="true">{chip.icon}</span><b>{t(chip.labelKey)}</b>
            </button>
          )
        })}
      </section>
    </>
  )
}
