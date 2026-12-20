import { categories } from '@dinevina/shared'
import type { ActiveFilterChip } from './venueFilters'

export default function DiscoveryFilters({
  area,
  priceRange,
  category,
  purpose,
  offer,
  privateRoom,
  meal,
  businessType,
  serviceType,
  amenity,
  sort,
  advancedFiltersOpen,
  activeFilters,
  onAreaChange,
  onPriceRangeChange,
  onCategoryChange,
  onPurposeChange,
  onOfferChange,
  onPrivateRoomChange,
  onMealChange,
  onBusinessTypeChange,
  onServiceTypeChange,
  onAmenityChange,
  onSortChange,
  onToggleAdvanced,
  onClearFilters,
}: {
  area: string
  priceRange: string
  category: string
  purpose: string
  offer: string
  privateRoom: string
  meal: string
  businessType: string
  serviceType: string
  amenity: string
  sort: string
  advancedFiltersOpen: boolean
  activeFilters: ActiveFilterChip[]
  onAreaChange: (value: string) => void
  onPriceRangeChange: (value: string) => void
  onCategoryChange: (value: string) => void
  onPurposeChange: (value: string) => void
  onOfferChange: (value: string) => void
  onPrivateRoomChange: (value: string) => void
  onMealChange: (value: string) => void
  onBusinessTypeChange: (value: string) => void
  onServiceTypeChange: (value: string) => void
  onAmenityChange: (value: string) => void
  onSortChange: (value: string) => void
  onToggleAdvanced: () => void
  onClearFilters: () => void
}) {
  return (
    <>
      <section className="top-filter-section content-width" aria-label="Tìm và lọc nhà hàng">
        <div className="pasgo-filter-shell" aria-label="Bộ lọc nhà hàng">
          <div className="pasgo-filter-bar">
            <label><span>⌖</span><select aria-label="Khu vực" value={area} onChange={(event) => onAreaChange(event.target.value)}><option>Tất cả khu vực</option><option>Quận 1</option><option>Quận 3</option><option>Quận 5</option><option>Quận 7</option><option>Bình Thạnh</option><option>Phú Nhuận</option><option>Tân Bình</option><option>Thủ Đức</option></select></label>
            <label><span>₫</span><select aria-label="Giá trung bình" value={priceRange} onChange={(event) => onPriceRangeChange(event.target.value)}><option>Giá trung bình</option><option>Dưới 200K</option><option>200K – 400K</option><option>Trên 400K</option></select></label>
            <label><span>♨</span><select aria-label="Đồ ăn chính" value={category} onChange={(event) => onCategoryChange(event.target.value)}><option value="Tất cả">Đồ ăn chính</option><option>Món Việt</option><option>Món Nhật</option><option>Lẩu</option><option>Nướng</option><option>Hải sản</option><option>Món chay</option><option>Ẩm thực Âu</option><option>Dimsum & Hoa</option><option>Đặt tiệc</option><option>Gia đình</option></select></label>
            <label><span>◎</span><select aria-label="Phù hợp" value={purpose} onChange={(event) => onPurposeChange(event.target.value)}><option>Phù hợp</option><option>Gia đình</option><option>Hẹn hò</option><option>Đặt tiệc</option><option>Tiếp khách</option><option>Sinh nhật</option><option>Sân vườn</option></select></label>
            <label><span>%</span><select aria-label="Ưu đãi" value={offer} onChange={(event) => onOfferChange(event.target.value)}><option>Ưu đãi</option><option>Có ưu đãi</option><option>Ưu đãi từ 15%</option></select></label>
            <label><span>▣</span><select aria-label="Phòng riêng" value={privateRoom} onChange={(event) => onPrivateRoomChange(event.target.value)}><option>Phòng riêng</option><option>Có phòng riêng</option></select></label>
            <button type="button" aria-expanded={advancedFiltersOpen} className={advancedFiltersOpen ? 'active' : ''} onClick={onToggleAdvanced}>
              ☷ Bộ lọc khác <span>{advancedFiltersOpen ? '−' : '+'}</span>
            </button>
          </div>
          {advancedFiltersOpen && (
            <div className="advanced-filter-panel">
              <label>Bữa ăn<select value={meal} onChange={(event) => onMealChange(event.target.value)}><option>Bữa ăn hàng ngày</option><option>Bữa trưa</option><option>Bữa tối</option><option>Ăn khuya</option></select></label>
              <label>Loại hình<select value={businessType} onChange={(event) => onBusinessTypeChange(event.target.value)}><option>Loại hình kinh doanh</option><option>Rooftop</option><option>Sân vườn</option><option>Món chay</option><option>Phòng VIP</option></select></label>
              <label>Kiểu phục vụ<select value={serviceType} onChange={(event) => onServiceTypeChange(event.target.value)}><option>Kiểu phục vụ</option><option>Phục vụ tại bàn</option><option>Omakase</option><option>Set menu</option></select></label>
              <label>Tiện ích<select value={amenity} onChange={(event) => onAmenityChange(event.target.value)}><option>Tất cả tiện ích</option><option>Phòng riêng</option><option>Bãi đỗ xe</option><option>Sân vườn</option><option>Ghế trẻ em</option><option>Có máy chiếu</option><option>Wi-Fi miễn phí</option></select></label>
              <label>Sắp xếp<select value={sort} onChange={(event) => onSortChange(event.target.value)}><option>Phù hợp nhất</option><option>Đánh giá cao</option><option>Giá thấp trước</option></select></label>
            </div>
          )}
          {activeFilters.length > 0 && (
            <div className="active-filter-row">
              <span>Đang lọc:</span>
              {activeFilters.map((item) => <b key={item.key}>{item.label}</b>)}
              <button type="button" onClick={onClearFilters}>Xóa tất cả</button>
            </div>
          )}
        </div>
      </section>

      <section className="category-section" aria-label="Danh mục nổi bật">
        <button type="button" className={`category-item ${category === 'Tất cả' ? 'active' : ''}`} onClick={() => onCategoryChange('Tất cả')}>
          <span>✦</span><b>Tất cả</b>
        </button>
        {categories.map(([icon, label]) => (
          <button type="button" key={label} className={`category-item ${category === label ? 'active' : ''}`} onClick={() => onCategoryChange(label)}>
            <span>{icon}</span><b>{label}</b>
          </button>
        ))}
      </section>
    </>
  )
}
