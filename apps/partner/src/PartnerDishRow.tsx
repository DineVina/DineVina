import type { PartnerDish } from '@dinevina/shared'

/** Một món trong bảng thực đơn (Figma B3-main): ảnh, tên + nhãn, giá, công tắc còn bán, Sửa, Xóa. */
export default function PartnerDishRow({
  dish,
  saving,
  confirmingDelete,
  onToggleAvailability,
  onEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  dish: PartnerDish
  saving: boolean
  confirmingDelete: boolean
  onToggleAvailability: (dish: PartnerDish) => void
  onEdit: (dish: PartnerDish) => void
  onRequestDelete: (dish: PartnerDish) => void
  onConfirmDelete: (dish: PartnerDish) => void
  onCancelDelete: () => void
}) {
  return (
    <article className={!dish.is_available ? 'dish-row unavailable' : 'dish-row'}>
      <span className="pv2-dish-thumb">
        {dish.image_url ? <img src={dish.image_url} alt={`Ảnh món ${dish.name}`} /> : <span aria-hidden="true">🍴</span>}
      </span>
      <div className="record-main">
        <div className="record-title">
          <h4>{dish.name}</h4>
          {dish.is_signature && <span className="dish-badge signature">Món đặc trưng</span>}
          {dish.dietary_tags.map((tag) => <span className="pv2-dish-tag" key={tag}>{tag}</span>)}
        </div>
        {dish.description && <p>{dish.description}</p>}
      </div>
      <strong className="pv2-dish-price">{dish.price_vnd.toLocaleString('vi-VN')}đ</strong>
      <div className="record-actions">
        <button
          type="button"
          className={`pv2-switch${dish.is_available ? ' is-on' : ''}`}
          aria-label={dish.is_available ? 'Đánh dấu hết món' : 'Mở bán lại'}
          disabled={saving}
          onClick={() => onToggleAvailability(dish)}
        >
          <span className="pv2-switch-track" aria-hidden="true" />
          <span>{dish.is_available ? 'Còn bán' : 'Hết món'}</span>
        </button>
        <button type="button" className="outline-button" disabled={saving} onClick={() => onEdit(dish)}>Sửa</button>
        {confirmingDelete ? (
          <>
            <button type="button" className="primary-button small" disabled={saving} onClick={() => onConfirmDelete(dish)}>Xác nhận xóa</button>
            <button type="button" className="outline-button" disabled={saving} onClick={onCancelDelete}>Hủy</button>
          </>
        ) : (
          <button type="button" className="pv2-text-button" disabled={saving} onClick={() => onRequestDelete(dish)}>Xóa</button>
        )}
      </div>
    </article>
  )
}
