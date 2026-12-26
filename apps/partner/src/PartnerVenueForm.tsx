import type { FormEvent } from 'react'
import {
  apiUrl,
  CUISINE_OPTIONS,
  HCMC_DISTRICT_OPTIONS,
  VENUE_REQUIRED_FIELD_LABELS,
} from '@dinevina/shared'

export type VenueFormState = {
  name: string
  tagline: string
  description: string
  address: string
  district: string
  cuisine: string
  min_budget_vnd: string
  max_budget_vnd: string
  max_capacity: string
  opening_hours: string
  contact_phone: string
  cover_image: string
  amenities_text: string
}

export function splitOpeningHours(value: string): [string, string] {
  const match = value.match(/^\s*(\d{2}:\d{2})?\s*-\s*(\d{2}:\d{2})?\s*$/)
  return match ? [match[1] || '', match[2] || ''] : ['', '']
}

export function validOpeningHours(value: string): boolean {
  const [start, end] = splitOpeningHours(value)
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(start)
    && /^([01]\d|2[0-3]):[0-5]\d$/.test(end) && end > start
}

export function getFormMissingFields(form: VenueFormState): string[] {
  const missing: string[] = []
  if (!form.name.trim()) missing.push('name')
  if (!form.description.trim()) missing.push('description')
  if (!form.address.trim()) missing.push('address')
  if (!form.district.trim()) missing.push('district')
  if (!form.cuisine.trim()) missing.push('cuisine')
  const minB = Number(form.min_budget_vnd)
  const maxB = Number(form.max_budget_vnd)
  if (!Number.isInteger(minB) || !Number.isInteger(maxB) || minB <= 0 || maxB < minB) {
    missing.push('price_range')
  }
  const cap = Number(form.max_capacity)
  if (!Number.isInteger(cap) || cap <= 0) missing.push('max_capacity')
  if (!validOpeningHours(form.opening_hours)) missing.push('opening_hours')
  const phone = form.contact_phone.trim()
  if (!phone || !/^[0-9+\-\s().]{8,32}$/.test(phone)) missing.push('contact_phone')
  const img = form.cover_image.trim()
  if (!img || (!img.startsWith('https://') && !img.startsWith('http://') && !img.startsWith('/'))) {
    missing.push('cover_image')
  }
  return missing
}

export default function PartnerVenueForm({
  editingTitle,
  hasPublishedVersion,
  returnReason,
  form,
  saving,
  uploading,
  uploadError,
  onUpload,
  onChange,
  onCancel,
  onSaveDraft,
  onSaveAndSubmit,
}: {
  editingTitle: string | null
  hasPublishedVersion: boolean
  returnReason?: string
  form: VenueFormState
  saving: boolean
  uploading: boolean
  uploadError: string
  onUpload: (file: File) => void
  onChange: (next: VenueFormState) => void
  onCancel: () => void
  onSaveDraft: (event: FormEvent<HTMLFormElement>) => void
  onSaveAndSubmit: () => void
}) {
  const missingFields = getFormMissingFields(form)
  const [openingTime, closingTime] = splitOpeningHours(form.opening_hours)
  const safePreviewUrl =
    form.cover_image.trim().startsWith('https://') ||
    form.cover_image.trim().startsWith('http://') ||
    form.cover_image.trim().startsWith('/')
      ? form.cover_image.trim()
      : ''

  return (
    <form className="promo-form-card feature-form" onSubmit={onSaveDraft}>
      <div className="staff-header-row">
        <div>
          <h4>{editingTitle ? `Chỉnh sửa hồ sơ: ${editingTitle}` : 'Tạo hồ sơ nhà hàng mới'}</h4>
          <p className="staff-subtitle">
            {hasPublishedVersion
              ? 'Nhà hàng đang hiển thị công khai. Chỉnh sửa sẽ tạo bản nháp mới; thông tin đang công khai được giữ nguyên tới khi Admin duyệt bản mới.'
              : 'Hồ sơ được lưu dưới dạng Bản nháp. Để gửi Admin duyệt, cần điền đủ 10 trường bắt buộc.'}
          </p>
        </div>
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Đóng
        </button>
      </div>

      {returnReason && (
        <div className="promo-reason-alert" role="note">
          <b>Ghi chú cần sửa từ quản trị viên:</b> {returnReason}
        </div>
      )}

      {missingFields.length > 0 && (
        <div className="onboard-missing-note" role="status">
          <b>Để gửi duyệt cần bổ sung ({missingFields.length}):</b>{' '}
          {missingFields.map((k) => VENUE_REQUIRED_FIELD_LABELS[k] || k).join(', ')}
        </div>
      )}

      <div className="promo-form-grid">
        <label className="promo-span-full">
          Tên nhà hàng *
          <input
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            placeholder="Ví dụ: Quán Bún Bò Huế Sông Hương"
            maxLength={200}
            required
          />
        </label>

        <label>
          Quận / khu vực *
          <input
            list="f2-hcmc-districts"
            value={form.district}
            onChange={(e) => onChange({ ...form, district: e.target.value })}
            placeholder="Chọn hoặc nhập quận tại TP.HCM"
            maxLength={100}
          />
          <datalist id="f2-hcmc-districts">
            {HCMC_DISTRICT_OPTIONS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>

        <label>
          Loại ẩm thực *
          <input
            list="f2-cuisines"
            value={form.cuisine}
            onChange={(e) => onChange({ ...form, cuisine: e.target.value })}
            placeholder="Ví dụ: Món Việt, Món Nhật, Hải sản..."
            maxLength={120}
          />
          <datalist id="f2-cuisines">
            {CUISINE_OPTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="promo-span-full">
          Địa chỉ chi tiết *
          <input
            value={form.address}
            onChange={(e) => onChange({ ...form, address: e.target.value })}
            placeholder="Ví dụ: 88 Pasteur, Phường Bến Nghé"
            maxLength={300}
          />
        </label>

        <label>
          Giá tối thiểu / khách (VNĐ) *
          <input
            type="number"
            min={0}
            step={1000}
            value={form.min_budget_vnd}
            onChange={(e) => onChange({ ...form, min_budget_vnd: e.target.value })}
            placeholder="180000"
          />
        </label>

        <label>
          Giá tối đa / khách (VNĐ) *
          <input
            type="number"
            min={0}
            step={1000}
            value={form.max_budget_vnd}
            onChange={(e) => onChange({ ...form, max_budget_vnd: e.target.value })}
            placeholder="380000"
          />
        </label>

        <label>
          Sức chứa tối đa (khách) *
          <input
            type="number"
            min={0}
            max={2000}
            step={1}
            value={form.max_capacity}
            onChange={(e) => onChange({ ...form, max_capacity: e.target.value })}
            placeholder="80"
          />
        </label>

        <div className="onboard-opening-hours" role="group" aria-labelledby="onboard-hours-label">
          <span id="onboard-hours-label">Giờ mở cửa *</span>
          <div className="onboard-hours-row">
            <label>
              Từ
              <input type="time" aria-label="Giờ mở cửa từ" value={openingTime}
                onChange={(e) => onChange({ ...form, opening_hours: e.target.value || closingTime ? `${e.target.value} - ${closingTime}` : '' })} />
            </label>
            <label>
              Đến
              <input type="time" aria-label="Giờ mở cửa đến" value={closingTime}
                onChange={(e) => onChange({ ...form, opening_hours: openingTime || e.target.value ? `${openingTime} - ${e.target.value}` : '' })} />
            </label>
          </div>
          {form.opening_hours.trim() && !validOpeningHours(form.opening_hours) && (
            <small>Chọn đầy đủ giờ; giờ kết thúc phải sau giờ bắt đầu trong cùng ngày. {openingTime || closingTime ? '' : `Giờ đã lưu: ${form.opening_hours}`}</small>
          )}
        </div>

        <label>
          Số điện thoại liên hệ *
          <input
            value={form.contact_phone}
            onChange={(e) => onChange({ ...form, contact_phone: e.target.value })}
            placeholder="028 3822 1688"
            maxLength={40}
          />
        </label>

        <label className="promo-span-full">
          Mô tả nhà hàng *
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            placeholder="Giới thiệu phong cách ẩm thực, không gian, sức chứa phòng VIP và điểm nổi bật..."
            maxLength={3000}
          />
        </label>

        <div className="promo-span-full">
          <label>
            Ảnh bìa nhà hàng *
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) onUpload(file)
              }} />
          </label>
          <p className="staff-subtitle">Chọn ảnh JPG, PNG hoặc WebP, tối đa 5 MB.</p>
          {uploading && <p role="status">Đang tải ảnh lên…</p>}
          {uploadError && <p className="reservation-error" role="alert">{uploadError}</p>}
        </div>

        {safePreviewUrl && (
          <div className="promo-span-full onboard-preview-row">
            <img
              className="onboard-preview-img"
              src={apiUrl(safePreviewUrl)}
              alt={form.name ? `Ảnh bìa ${form.name}` : 'Xem trước ảnh bìa nhà hàng'}
            />
            <span className="staff-subtitle">Xem trước ảnh bìa sẽ hiển thị với khách.</span>
          </div>
        )}

        <label>
          Khẩu hiệu ngắn (tùy chọn)
          <input
            value={form.tagline}
            onChange={(e) => onChange({ ...form, tagline: e.target.value })}
            placeholder="Hương vị truyền thống giữa trung tâm Sài Gòn"
            maxLength={300}
          />
        </label>

        <label>
          Tiện ích (ngăn cách bởi dấu phẩy)
          <input
            value={form.amenities_text}
            onChange={(e) => onChange({ ...form, amenities_text: e.target.value })}
            placeholder="Phòng riêng, Bãi đỗ xe, Ghế trẻ em"
          />
        </label>
      </div>

      <div className="modal-action-row">
        <button type="button" className="outline-button" onClick={onCancel} disabled={saving}>
          Hủy
        </button>
        <button type="submit" className="outline-button" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu bản nháp'}
        </button>
        <button type="button" className="primary-button" disabled={saving} onClick={onSaveAndSubmit}>
          {saving ? 'Đang gửi…' : 'Lưu & Gửi duyệt'}
        </button>
      </div>
    </form>
  )
}
