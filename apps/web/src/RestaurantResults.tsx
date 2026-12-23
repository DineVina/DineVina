import { DEFAULT_PAGE_SIZE, bookingDateLabel } from '@dinevina/shared'
import type { Venue } from '@dinevina/shared'
import type { BookingCriteria } from './BookingModal'
import VenueCard from './VenueCard'

export type BookingDiscovery = { criteria: BookingCriteria; excludeVenueId?: string }

export default function RestaurantResults({
  discovery, venues, total, page, loading, connected,
  onClearDiscovery, onPageChange, onRetry, onClearSearch, onBook, onDetail,
}: {
  discovery: BookingDiscovery | null
  venues: Venue[]
  total: number
  page: number
  loading: boolean
  connected: boolean
  onClearDiscovery: () => void
  onPageChange: (page: number) => void
  onRetry: () => void
  onClearSearch: () => void
  onBook: (venue: Venue) => void
  onDetail: (venue: Venue) => void
}) {
  return (
    <section id="restaurants" className="restaurants-section content-width" tabIndex={-1} aria-labelledby="restaurant-results-heading">
      <div className="section-heading" data-reveal><div><p className="eyebrow">Tuyển chọn cho bạn</p><h2 id="restaurant-results-heading">{discovery?.excludeVenueId ? 'Tìm quán khác' : 'Nhà hàng nổi bật tại Sài Gòn'}</h2><p>Không gian đẹp, thông tin rõ ràng và khung giờ còn trống theo thời gian thực.</p></div><span className="result-count">{loading ? 'Đang tải…' : `${total} kết quả`}</span></div>
      {discovery && (
        <div className="booking-discovery-context">
          <p><b>{bookingDateLabel(discovery.criteria.date)} · {discovery.criteria.partySize} khách{discovery.criteria.preferredTime && ' · ' + discovery.criteria.preferredTime}</b> <span>Chọn một quán để kiểm tra giờ còn chỗ.</span></p>
          <button type="button" className="outline-button" onClick={onClearDiscovery}>Bỏ tiêu chí đặt bàn</button>
        </div>
      )}
      {loading ? (
        <div className="empty-state" role="status"><span>◷</span><h3>Đang tải danh sách nhà hàng…</h3><p>Vui lòng chờ trong giây lát.</p></div>
      ) : venues.length > 0 ? (
        <div className="venue-grid">{venues.map((venue) => <VenueCard key={venue.id} venue={venue} onBook={onBook} onDetail={onDetail} />)}</div>
      ) : (
        <div className="empty-state" role={connected ? 'status' : 'alert'}>
          <span>⌕</span>
          <h3>{!connected ? 'Không kết nối được dữ liệu nhà hàng' : 'Chưa tìm thấy lựa chọn phù hợp'}</h3>
          <p>{!connected ? 'Vui lòng kiểm tra kết nối máy chủ rồi thử tải lại.' : 'Thử nới lỏng một vài tiêu chí trong bộ lọc hoặc xóa từ khóa tìm kiếm.'}</p>
          {!connected ? (
            <button type="button" className="outline-button" onClick={onRetry}>Thử lại</button>
          ) : (
            <button type="button" className="ghost-button" onClick={onClearSearch}>Xóa bộ lọc</button>
          )}
        </div>
      )}
      {total > DEFAULT_PAGE_SIZE && <nav className="venue-pagination" aria-label="Phân trang nhà hàng"><button type="button" disabled={page === 1} onClick={() => onPageChange(page - 1)}>Trang trước</button><span>Trang <b>{page}</b> / {Math.ceil(total / DEFAULT_PAGE_SIZE)}</span><button type="button" disabled={page * DEFAULT_PAGE_SIZE >= total} onClick={() => onPageChange(page + 1)}>Trang sau</button></nav>}
    </section>
  )
}
