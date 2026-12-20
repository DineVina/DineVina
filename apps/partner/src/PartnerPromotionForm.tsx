import type { FormEvent } from 'react'
import type { PromotionDiscountType, PromotionKind } from '@dinevina/shared'

export type PromotionFormState = {
  kind: PromotionKind
  title: string
  description: string
  discount_type: PromotionDiscountType
  discount_value: string
  conditions: string
  image_url: string
  starts_at: string
  ends_at: string
}

export default function PartnerPromotionForm({
  editingTitle,
  hasPublishedVersion,
  form,
  saving,
  onChange,
  onCancel,
  onSubmit,
}: {
  editingTitle: string | null
  hasPublishedVersion: boolean
  form: PromotionFormState
  saving: boolean
  onChange: (next: PromotionFormState) => void
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <form className="promo-form-card feature-form" onSubmit={onSubmit}>
      <div className="staff-header-row">
        <div>
          <h4>{editingTitle ? `Chỉnh sửa: ${editingTitle}` : 'Tạo bản nháp khuyến mãi mới'}</h4>
          <p className="staff-subtitle">
            {hasPublishedVersion
              ? 'Bản nháp chỉnh sửa sẽ tạo phiên bản mới chờ duyệt; bản đã duyệt hiện tại vẫn hiển thị cho khách đến khi được duyệt thay thế.'
              : 'Mọi khuyến mãi được lưu ở trạng thái Bản nháp (Draft) trước khi bạn bấm Gửi duyệt.'}
          </p>
        </div>
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Đóng
        </button>
      </div>

      <div className="promo-form-grid">
        <label>
          Loại nội dung
          <select
            value={form.kind}
            onChange={(e) => {
              const nextKind = e.target.value as PromotionKind
              onChange({
                ...form,
                kind: nextKind,
                discount_type: nextKind === 'editorial_content' ? 'none' : form.discount_type === 'none' ? 'percent' : form.discount_type,
                discount_value: nextKind === 'editorial_content' ? '0' : form.discount_value || '15',
              })
            }}
          >
            <option value="promotion">Khuyến mãi / Ưu đãi</option>
            <option value="editorial_content">Nội dung giới thiệu nhà hàng</option>
          </select>
        </label>

        <label className="promo-span-full">
          Tiêu đề *
          <input
            value={form.title}
            onChange={(e) => onChange({ ...form, title: e.target.value })}
            placeholder="Ví dụ: Giảm 20% bàn nhóm từ 4 khách buổi tối"
            maxLength={200}
            required
          />
        </label>

        <label>
          Hình thức giảm giá
          <select
            value={form.discount_type}
            disabled={form.kind === 'editorial_content'}
            onChange={(e) => onChange({ ...form, discount_type: e.target.value as PromotionDiscountType })}
          >
            <option value="percent">Theo phần trăm (%)</option>
            <option value="amount_vnd">Theo số tiền (VNĐ)</option>
            {form.kind === 'editorial_content' && <option value="none">Không giảm giá</option>}
          </select>
        </label>

        <label>
          Mức giảm ({form.discount_type === 'percent' ? '%' : form.discount_type === 'amount_vnd' ? 'VNĐ' : '—'})
          <input
            type="number"
            min={form.discount_type === 'none' ? 0 : 1}
            max={form.discount_type === 'percent' ? 100 : undefined}
            step={1}
            disabled={form.discount_type === 'none'}
            value={form.discount_value}
            onChange={(e) => onChange({ ...form, discount_value: e.target.value })}
            required={form.discount_type !== 'none'}
          />
        </label>

        <label>
          Bắt đầu hiệu lực (Giờ Việt Nam) *
          <input
            type="datetime-local"
            value={form.starts_at}
            onChange={(e) => onChange({ ...form, starts_at: e.target.value })}
            required
          />
        </label>

        <label>
          Kết thúc hiệu lực (Giờ Việt Nam) *
          <input
            type="datetime-local"
            value={form.ends_at}
            onChange={(e) => onChange({ ...form, ends_at: e.target.value })}
            required
          />
        </label>

        <label className="promo-span-full">
          Điều kiện áp dụng {form.kind === 'promotion' ? '*' : '(tùy chọn)'}
          <textarea
            rows={2}
            value={form.conditions}
            onChange={(e) => onChange({ ...form, conditions: e.target.value })}
            placeholder="Ví dụ: Đặt bàn trước ít nhất 2 giờ, áp dụng nhóm từ 4 khách, không cộng dồn combo."
            maxLength={2000}
            required={form.kind === 'promotion'}
          />
        </label>

        <label className="promo-span-full">
          Mô tả chi tiết
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            placeholder="Giới thiệu điểm nổi bật của ưu đãi hoặc sự kiện tại nhà hàng..."
            maxLength={2000}
          />
        </label>

        <label className="promo-span-full">
          Đường dẫn ảnh minh họa (http(s):// hoặc /...)
          <input
            value={form.image_url}
            onChange={(e) => onChange({ ...form, image_url: e.target.value })}
            placeholder="https://images.unsplash.com/..."
            maxLength={500}
          />
        </label>
      </div>

      <div className="modal-action-row">
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Hủy
        </button>
        <button type="submit" className="primary-button" disabled={saving}>
          {saving ? 'Đang lưu…' : editingTitle ? 'Lưu bản nháp chỉnh sửa' : 'Lưu bản nháp'}
        </button>
      </div>
    </form>
  )
}
