import { FormEvent } from 'react'

export type DishFormState = {
  category_name: string
  name: string
  description: string
  price_vnd: string
  image_url: string
  dietary_tags: string
  is_signature: boolean
  is_available: boolean
}

export const EMPTY_DISH_FORM: DishFormState = {
  category_name: 'Món chính',
  name: '',
  description: '',
  price_vnd: '0',
  image_url: '',
  dietary_tags: '',
  is_signature: false,
  is_available: true,
}

export default function PartnerMenuForm({
  editingName,
  form,
  categoryOptions,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  editingName: string | null
  form: DishFormState
  categoryOptions: string[]
  saving: boolean
  onChange: (next: DishFormState) => void
  onCancel: () => void
  onSubmit: (event: FormEvent) => void
}) {
  return (
    <form className="partner-menu-form" onSubmit={onSubmit}>
      <div className="detail-section-heading">
        <div>
          <h4>{editingName ? `Chỉnh sửa: ${editingName}` : 'Thêm món mới'}</h4>
          <p>Tên không rỗng, giá số nguyên ≥ 0 VNĐ. Danh mục mặc định là Món chính, đổi nếu cần.</p>
        </div>
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Đóng
        </button>
      </div>
      <fieldset className="pv2-chip-field">
        <legend>Danh mục</legend>
        <div className="pv2-chip-group">
          {categoryOptions.map((cat) => (
            <label key={cat} className={`pv2-chip${form.category_name === cat ? ' is-active' : ''}`}>
              <input
                type="radio"
                name="dish-category"
                value={cat}
                checked={form.category_name === cat}
                onChange={() => onChange({ ...form, category_name: cat })}
              />
              <span>{cat}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-grid">
        <label>
          Tên món
          <input
            required
            maxLength={200}
            value={form.name}
            onChange={(event) => onChange({ ...form, name: event.target.value })}
            placeholder="Ví dụ: Gỏi cuốn tôm thịt"
          />
        </label>
        <label>
          Giá niêm yết (VNĐ)
          <input
            required
            type="number"
            min={0}
            step={1}
            value={form.price_vnd}
            onChange={(event) => onChange({ ...form, price_vnd: event.target.value })}
          />
        </label>
        <label>
          Tag ăn kiêng (cách nhau bằng dấu phẩy)
          <input
            value={form.dietary_tags}
            onChange={(event) => onChange({ ...form, dietary_tags: event.target.value })}
            placeholder="Chay, Ít dầu mỡ"
          />
        </label>
      </div>
      <label className="partner-menu-field-full">
        Mô tả món ăn
        <textarea
          rows={2}
          maxLength={2000}
          value={form.description}
          onChange={(event) => onChange({ ...form, description: event.target.value })}
          placeholder="Nguyên liệu, hương vị hoặc khẩu phần gợi ý"
        />
      </label>
      <label className="partner-menu-field-full">
        Link ảnh minh họa (tùy chọn)
        <input
          maxLength={500}
          value={form.image_url}
          onChange={(event) => onChange({ ...form, image_url: event.target.value })}
          placeholder="https://..."
        />
      </label>
      <div className="partner-menu-checks">
        <label>
          <input
            type="checkbox"
            checked={form.is_signature}
            onChange={(event) => onChange({ ...form, is_signature: event.target.checked })}
          />
          Món đặc trưng
        </label>
        <label>
          <input
            type="checkbox"
            checked={form.is_available}
            onChange={(event) => onChange({ ...form, is_available: event.target.checked })}
          />
          Còn bán
        </label>
      </div>
      <div className="modal-action-row">
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Hủy
        </button>
        <button type="submit" className="primary-button" disabled={saving}>
          {saving ? 'Đang lưu…' : editingName ? 'Lưu thay đổi' : 'Thêm vào thực đơn'}
        </button>
      </div>
    </form>
  )
}
