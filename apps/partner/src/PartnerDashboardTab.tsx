import { PARTNER_DASHBOARD_PAGE_SIZE, eventStatusLabel, eventStatusTone, formatBookingDate, getStatusMeta } from '@dinevina/shared'
import type { PartnerDashboard } from '@dinevina/shared'

export default function PartnerDashboardTab({
  dashboard,
  loading = false,
  statusFilter,
  dateFilter,
  query,
  page,
  onStatusFilterChange,
  onDateFilterChange,
  onQueryChange,
  onPageChange,
  onRefresh,
}: {
  dashboard: PartnerDashboard | null
  loading?: boolean
  statusFilter: string
  dateFilter: string
  query: string
  page: number
  onStatusFilterChange: (value: string) => void
  onDateFilterChange: (value: string) => void
  onQueryChange: (value: string) => void
  onPageChange: (nextPage: number) => void
  onRefresh: () => void
}) {
  const reservationItems = dashboard?.reservation_queue.items || []
  const reservationTotal = dashboard?.reservation_queue.total ?? 0
  const eventItems = dashboard?.event_queue.items || []

  return (
    <div className="f7-body">
      <div className="f7-summary-grid">
        <article>
          <span>Chờ xác nhận</span>
          <b>{dashboard?.summary.pending_reservations ?? 0}</b>
        </article>
        <article>
          <span>Đã xác nhận hôm nay</span>
          <b>{dashboard?.summary.confirmed_today ?? 0}</b>
        </article>
        <article>
          <span>Yêu cầu tiệc mở</span>
          <b>{dashboard?.summary.open_event_inquiries ?? 0}</b>
        </article>
        <article>
          <span>Ghế đã giữ hôm nay</span>
          <b>{dashboard?.summary.seats_reserved_today ?? 0}</b>
        </article>
        <article>
          <span>Khung khóa 7 ngày</span>
          <b>{dashboard?.summary.active_blocked_slots_next_7_days ?? 0}</b>
        </article>
      </div>
      <form className="f7-filter-row" onSubmit={(event) => event.preventDefault()}>
        <select
          aria-label="Lọc trạng thái đặt bàn"
          value={statusFilter}
          onChange={(event) => {
            onStatusFilterChange(event.target.value)
            onPageChange(1)
          }}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="Pending confirmation">Chờ xác nhận</option>
          <option value="Confirmed">Đã xác nhận</option>
        </select>
        <input
          type="date"
          aria-label="Lọc theo ngày"
          value={dateFilter}
          onChange={(event) => {
            onDateFilterChange(event.target.value)
            onPageChange(1)
          }}
        />
        <input
          aria-label="Tìm mã, tên hoặc số điện thoại"
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value)
            onPageChange(1)
          }}
          placeholder="Tìm mã, tên hoặc SĐT"
        />
        <button type="button" className="outline-button" onClick={onRefresh} disabled={loading}>
          Làm mới
        </button>
      </form>
      <div className="pv2-dash-grid">
      <section className="pv2-dash-card">
        <div className="detail-section-heading">
          <div>
            <h3>Yêu cầu đặt bàn</h3>
            <p>Ưu tiên các yêu cầu chờ xác nhận sắp đến hạn phản hồi.</p>
          </div>
          <span>{reservationTotal} yêu cầu</span>
        </div>
        <div className="record-list compact f7-list" aria-busy={loading}>
          {loading ? (
            <div className="empty-inline" role="status">Đang lọc danh sách đặt bàn…</div>
          ) : reservationItems.length === 0 ? (
            <div className="empty-inline">Không có yêu cầu phù hợp.</div>
          ) : (
            reservationItems.map((item) => {
              const statusMeta = getStatusMeta(item.status)
              return (
                <article key={item.id}>
                  <div className="record-main">
                    <div className="record-title">
                      <h4>
                        {item.customer_name} · {item.party_size} khách
                      </h4>
                      <span className={`staff-badge ${statusMeta.tone}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <p>
                      {formatBookingDate(item.reserved_date)} · {item.reserved_time} · Mã{' '}
                      {item.reservation_code} · {item.customer_phone}
                    </p>
                    <p>{item.special_requests || 'Không có ghi chú đặc biệt'}</p>
                  </div>
                  <small>
                    {item.response_deadline
                      ? new Date(item.response_deadline).toLocaleTimeString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </small>
                </article>
              )
            })
          )}
        </div>
        <div className="f7-pagination">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange(Math.max(1, page - 1))}
          >
            ← Trước
          </button>
          <span>Trang {dashboard?.reservation_queue.page ?? page}</span>
          <button
            type="button"
            disabled={page * PARTNER_DASHBOARD_PAGE_SIZE >= reservationTotal || loading}
            onClick={() => onPageChange(page + 1)}
          >
            Sau →
          </button>
        </div>
      </section>
      <section className="pv2-dash-card pv2-dash-side">
        <div className="detail-section-heading">
          <div>
            <h3>Yêu cầu đặt tiệc</h3>
            <p>Theo dõi các yêu cầu đặt tiệc mới và đang trao đổi.</p>
          </div>
          <span>{dashboard?.event_queue.total ?? 0} yêu cầu</span>
        </div>
        <div className="record-list compact f7-list">
          {eventItems.length === 0 ? (
            <div className="empty-inline">Chưa có yêu cầu đặt tiệc nào.</div>
          ) : (
            eventItems.map((item) => (
              <article key={item.id}>
                <div className="record-main">
                  <div className="record-title">
                    <h4>
                      {item.occasion} · {item.party_size} khách
                    </h4>
                    <span className={`staff-badge ${eventStatusTone(item.status)}`}>
                      {eventStatusLabel(item.status)}
                    </span>
                  </div>
                  <p>
                    {item.customer_name} · {formatBookingDate(item.preferred_date)} · Ngân sách{' '}
                    {item.budget_min_vnd.toLocaleString('vi-VN')}–
                    {item.budget_max_vnd.toLocaleString('vi-VN')}đ
                  </p>
                  <p>{item.last_message_preview}</p>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
      </div>
    </div>
  )
}
