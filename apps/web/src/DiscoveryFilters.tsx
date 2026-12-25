import {
  DEFAULT_AMENITY,
  DEFAULT_CUISINE,
  OFFER_OPTIONS,
  PRICE_RANGE_OPTIONS,
  SORT_OPTIONS,
  ensureOptionIncluded,
} from './venueFilters'
import type { ActiveFilterChip } from './venueFilters'

export default function DiscoveryFilters({
  priceRange,
  cuisine,
  cuisineOptions,
  offer,
  amenity,
  amenityOptions,
  sort,
  activeFilters,
  onPriceRangeChange,
  onCuisineChange,
  onOfferChange,
  onAmenityChange,
  onSortChange,
  onClearFilters,
}: {
  priceRange: string
  cuisine: string
  cuisineOptions: string[]
  offer: string
  amenity: string
  amenityOptions: string[]
  sort: string
  activeFilters: ActiveFilterChip[]
  onPriceRangeChange: (value: string) => void
  onCuisineChange: (value: string) => void
  onOfferChange: (value: string) => void
  onAmenityChange: (value: string) => void
  onSortChange: (value: string) => void
  onClearFilters: () => void
}) {
  const cuisines = ensureOptionIncluded(cuisineOptions, cuisine, DEFAULT_CUISINE)
  const amenities = ensureOptionIncluded(amenityOptions, amenity, DEFAULT_AMENITY)

  return (
    <section className="top-filter-section content-width" aria-label="Tìm và lọc nhà hàng">
      <div className="pasgo-filter-shell" aria-label="Bộ lọc nhà hàng">
        <div className="pasgo-filter-bar">
          <label>
            <span aria-hidden="true">₫</span>
            <select aria-label="Giá trung bình" value={priceRange} onChange={(event) => onPriceRangeChange(event.target.value)}>
              {PRICE_RANGE_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            <span aria-hidden="true">♨</span>
            <select aria-label="Ẩm thực" value={cuisine} onChange={(event) => onCuisineChange(event.target.value)}>
              <option value={DEFAULT_CUISINE}>Tất cả ẩm thực</option>
              {cuisines.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            <span aria-hidden="true">%</span>
            <select aria-label="Ưu đãi" value={offer} onChange={(event) => onOfferChange(event.target.value)}>
              <option value="" disabled hidden>Ưu đãi</option>
              {OFFER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span aria-hidden="true">▣</span>
            <select aria-label="Tiện ích" value={amenity} onChange={(event) => onAmenityChange(event.target.value)}>
              <option value={DEFAULT_AMENITY}>{DEFAULT_AMENITY}</option>
              {amenities.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            <span aria-hidden="true">⇅</span>
            <select aria-label="Sắp xếp" value={sort} onChange={(event) => onSortChange(event.target.value)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        </div>
        {activeFilters.length > 0 && (
          <div className="active-filter-row">
            <span>Đang lọc:</span>
            {activeFilters.map((item) => <b key={item.key}>{item.label}</b>)}
            <button type="button" onClick={onClearFilters}>Xóa tất cả</button>
          </div>
        )}
      </div>
    </section>
  )
}
