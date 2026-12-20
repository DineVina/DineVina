import type { NotificationItem } from '@dinevina/shared'

export function NotificationPanel({
  notifications,
  onClose,
  onReadOne,
  onReadAll,
}: {
  notifications: NotificationItem[]
  onClose: () => void
  onReadOne: (id: number) => void
  onReadAll: () => void
}) {
  return (
    <aside className="notification-panel" aria-label="Thông báo">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Cập nhật mới</p>
          <h3>Thông báo</h3>
        </div>
        <button type="button" aria-label="Đóng thông báo" onClick={onClose}>×</button>
      </div>
      {notifications.map((item) => (
        <button type="button" className={item.read ? 'read' : ''} key={item.id} onClick={() => onReadOne(item.id)}>
          <b>{item.title}</b>
          <span>{item.message}</span>
        </button>
      ))}
      <button type="button" className="mark-all-button" onClick={onReadAll}>
        Đánh dấu tất cả đã đọc
      </button>
    </aside>
  )
}

export function AssistantPanel({
  onClose,
  onSelectCategory,
  onSelectQuery,
}: {
  onClose: () => void
  onSelectCategory: (category: string) => void
  onSelectQuery: (query: string) => void
}) {
  return (
    <aside className="assistant-panel" aria-label="Trợ lý AI">
      <button type="button" className="modal-close" aria-label="Đóng trợ lý AI" onClick={onClose}>×</button>
      <div className="assistant-icon">✦</div>
      <p className="eyebrow">Trợ lý DineVina · Dùng thử</p>
      <h2>Hôm nay bạn muốn một bữa ăn thế nào?</h2>
      <p>Mình có thể gợi ý theo dịp, số người, ngân sách và không gian bạn thích.</p>
      <div className="suggestion-list">
        <button type="button" onClick={() => { onSelectCategory('Gia đình'); onClose() }}>
          👨‍👩‍👧 Ăn tối gia đình, có trẻ nhỏ
        </button>
        <button type="button" onClick={() => { onSelectCategory('Đặt tiệc'); onClose() }}>
          🎉 Sinh nhật khoảng 10 người
        </button>
        <button type="button" onClick={() => { onSelectQuery('Phở bò Wagyu'); onClose() }}>
          🍲 Thử tìm món: Phở bò Wagyu
        </button>
      </div>
      <small>Gợi ý nhanh dựa trên nhu cầu phổ biến của thực khách.</small>
    </aside>
  )
}
