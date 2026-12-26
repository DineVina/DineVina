import { useCallback, useEffect, useState } from 'react'
import { PartnerVenueSideDetail } from './PartnerSideDetails'
import type { FormEvent } from 'react'
import {
  VENUE_REQUIRED_FIELD_LABELS,
  createPartnerVenueDraft,
  fetchPartnerVenues,
  formatStaffApiError,
  submitPartnerVenue,
  updatePartnerVenueDraft,
  uploadVenueCover,
} from '@dinevina/shared'
import type { PartnerActor, StaffVenueItem, VenueWritePayload } from '@dinevina/shared'
import PartnerVenueCard from './PartnerVenueCard'
import PartnerVenueForm, { getFormMissingFields, validOpeningHours } from './PartnerVenueForm'
import type { VenueFormState } from './PartnerVenueForm'

function emptyFormState(): VenueFormState {
  return {
    name: '',
    tagline: '',
    description: '',
    address: '',
    district: 'Quận 1',
    cuisine: 'Món Việt',
    min_budget_vnd: '180000',
    max_budget_vnd: '380000',
    max_capacity: '60',
    opening_hours: '10:00 - 22:00',
    contact_phone: '',
    cover_image: '',
    amenities_text: '',
  }
}

export default function PartnerOnboarding({
  actor,
  onNotify,
  onVenuesChanged,
}: {
  actor: PartnerActor
  onNotify?: (title: string, msg: string) => void
  onVenuesChanged?: () => void
}) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [items, setItems] = useState<StaffVenueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingVenue, setEditingVenue] = useState<StaffVenueItem | null>(null)
  const [form, setForm] = useState<VenueFormState>(() => emptyFormState())
  const [reloadTick, setReloadTick] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const refresh = useCallback(() => setReloadTick((v) => v + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchPartnerVenues(actor, statusFilter, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setItems(res.items)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setItems([])
          setError(formatStaffApiError(err, 'Không tải được danh sách hồ sơ nhà hàng.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [actor, statusFilter, reloadTick])

  function openCreateForm() {
    setEditingVenue(null)
    setForm(emptyFormState())
    setFormOpen(true)
    setError('')
    setNotice('')
    setUploadError('')
  }

  function openEditForm(venue: StaffVenueItem) {
    const rev = venue.latest_revision
    setEditingVenue(venue)
    setForm({
      name: rev.name,
      tagline: rev.tagline,
      description: rev.description,
      address: rev.address,
      district: rev.district,
      cuisine: rev.cuisine,
      min_budget_vnd: String(rev.min_budget_vnd),
      max_budget_vnd: String(rev.max_budget_vnd),
      max_capacity: String(rev.max_capacity),
      opening_hours: rev.opening_hours,
      contact_phone: rev.contact_phone,
      cover_image: rev.cover_image,
      amenities_text: [...new Set(rev.amenities.map((item) =>
        /^(wi-?fi( miễn phí)?|free[ _-]wi-?fi)$/i.test(item.trim()) ? 'Wi-Fi' : item,
      ))].join(', '),
    })
    setFormOpen(true)
    setError('')
    setNotice('')
    setUploadError('')
  }

  async function uploadCover(file: File) {
    setUploadError('')
    if (file.size > 5 * 1024 * 1024) { setUploadError('Ảnh không được lớn hơn 5 MB.'); return }
    setUploading(true)
    try {
      const result = await uploadVenueCover(actor, file)
      setForm((current) => ({ ...current, cover_image: result.url }))
    } catch (err) {
      setUploadError(formatStaffApiError(err, 'Không tải ảnh lên được. Vui lòng thử lại.'))
    } finally { setUploading(false) }
  }

  function buildPayload(): VenueWritePayload | null {
    const cleanName = form.name.trim()
    if (!cleanName) {
      setError('Tên nhà hàng không được để trống.')
      return null
    }
    const minB = Number(form.min_budget_vnd || 0)
    const maxB = Number(form.max_budget_vnd || 0)
    const cap = Number(form.max_capacity || 0)
    if (!Number.isInteger(minB) || minB < 0 || !Number.isInteger(maxB) || maxB < minB) {
      setError('Khoảng giá VNĐ phải là số nguyên không âm và giá tối đa >= giá tối thiểu.')
      return null
    }
    if (!Number.isInteger(cap) || cap < 0) {
      setError('Sức chứa phải là số nguyên không âm.')
      return null
    }
    if (form.opening_hours.trim() && !validOpeningHours(form.opening_hours)) {
      setError('Vui lòng chọn đầy đủ giờ mở cửa; giờ kết thúc phải sau giờ bắt đầu trong cùng ngày.')
      return null
    }
    const amenities = form.amenities_text
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    return {
      name: cleanName,
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      address: form.address.trim(),
      district: form.district.trim(),
      cuisine: form.cuisine.trim(),
      price_range: '',
      min_budget_vnd: minB,
      max_budget_vnd: maxB,
      max_capacity: cap,
      opening_hours: form.opening_hours.trim(),
      contact_phone: form.contact_phone.trim(),
      cover_image: form.cover_image.trim(),
      amenities,
      ...(editingVenue ? { expected_revision: editingVenue.latest_revision.revision_number } : {}),
    }
  }

  async function saveDraftInternal(alsoSubmit: boolean) {
    const payload = buildPayload()
    if (!payload) return

    if (alsoSubmit) {
      const missing = getFormMissingFields(form)
      if (missing.length > 0) {
        const labels = missing.map((k) => VENUE_REQUIRED_FIELD_LABELS[k] || k).join(', ')
        setError(`Không thể gửi duyệt vì thiếu trường bắt buộc: ${labels}.`)
        return
      }
    }

    setSaving(true)
    setError('')
    setNotice('')
    try {
      const saved = editingVenue
        ? await updatePartnerVenueDraft(actor, editingVenue.id, payload)
        : await createPartnerVenueDraft(actor, payload)
      setEditingVenue(saved)
      refresh()
      onVenuesChanged?.()

      if (alsoSubmit) {
        const submitted = await submitPartnerVenue(
          actor,
          saved.id,
          saved.latest_revision.revision_number,
        )
        setNotice(`Đã gửi duyệt hồ sơ "${submitted.latest_revision.name}" lên Admin.`)
        onNotify?.('Đã gửi duyệt hồ sơ nhà hàng', submitted.latest_revision.name)
      } else {
        setNotice(
          `Đã lưu bản nháp hồ sơ "${saved.latest_revision.name}". Bạn có thể bấm "Gửi duyệt" khi đã điền đủ thông tin.`,
        )
        onNotify?.('Đã lưu bản nháp hồ sơ', saved.latest_revision.name)
      }
      setFormOpen(false)
      setEditingVenue(null)
    } catch (err) {
      setError(formatStaffApiError(err, 'Không lưu được hồ sơ nhà hàng.'))
    } finally {
      setSaving(false)
    }
  }

  function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void saveDraftInternal(false)
  }

  async function handleSubmitReview(venue: StaffVenueItem) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await submitPartnerVenue(actor, venue.id, venue.latest_revision.revision_number)
      setNotice(`Đã gửi hồ sơ "${venue.latest_revision.name}" vào hàng chờ Admin duyệt.`)
      onNotify?.('Đã gửi duyệt hồ sơ nhà hàng', venue.latest_revision.name)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không gửi duyệt được hồ sơ nhà hàng.'))
    } finally {
      setSaving(false)
    }
  }

  const selectedVenue = items.find((venue) => venue.id === selectedId) ?? items[0] ?? null

  return (
    <div className="staff-panel">
      <div className="staff-header-row">
        <div>
          <h3>Hồ sơ nhà hàng & Đăng ký đối tác</h3>
          <p className="staff-subtitle">
            Tạo hồ sơ nhà hàng mới, bổ sung đầy đủ thông tin bắt buộc và gửi quản trị viên kiểm duyệt để công khai với khách.
          </p>
        </div>
        <div className="partner-menu-actions">
          <button type="button" className="outline-button" onClick={refresh} disabled={loading || saving || uploading}>
            Làm mới
          </button>
          <button type="button" className="primary-button small" onClick={openCreateForm} disabled={saving || uploading}>
            + Tạo hồ sơ nhà hàng
          </button>
        </div>
      </div>

      <div className="staff-filter-bar">
        <label>
          <span>Lọc theo trạng thái</span>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">Tất cả</option>
            <option value="draft">Bản nháp</option>
            <option value="pending">Chờ duyệt</option>
            <option value="returned">Cần sửa</option>
            <option value="approved">Đã duyệt</option>
            <option value="suspended">Tạm ngưng</option>
          </select>
        </label>
      </div>

      {error && (
        <div className="staff-alert error" role="alert">
          <span>! {error}</span>
          <button type="button" className="outline-button" onClick={refresh}>Thử lại</button>
        </div>
      )}
      {notice && <div className="workspace-message" role="status">{notice}</div>}

      <div className={`pv2-split${formOpen ? ' has-form' : ''}`}>
      <div className="pv2-split-main">
      {loading ? (
        <div className="empty-inline" role="status">Đang tải danh sách hồ sơ nhà hàng…</div>
      ) : error && !items.length ? null : items.length === 0 ? (
        <div className="empty-inline" role="status">
          Chưa có hồ sơ nhà hàng nào ở bộ lọc này. Nhấn “+ Tạo hồ sơ nhà hàng” để bắt đầu.
        </div>
      ) : (
        <div className="promo-card-stack pv2-list-card">
          {items.map((venue) => (
            <PartnerVenueCard
              key={venue.id}
              venue={venue}
              saving={saving || uploading}
              selected={!formOpen && venue.id === selectedVenue?.id}
              onSelect={(target) => { setSelectedId(target.id); setFormOpen(false); setEditingVenue(null) }}
              onEdit={openEditForm}
              onSubmitReview={(target) => void handleSubmitReview(target)}
            />
          ))}
        </div>
      )}
      </div>

      <div className="pv2-split-side">
      {formOpen ? (
        <PartnerVenueForm
          editingTitle={editingVenue?.latest_revision.name ?? null}
          hasPublishedVersion={Boolean(editingVenue?.has_published_version)}
          returnReason={
            editingVenue?.latest_revision.status === 'returned'
              ? editingVenue.latest_revision.decision_reason
              : undefined
          }
          form={form}
          saving={saving || uploading}
          uploading={uploading}
          uploadError={uploadError}
          onUpload={(file) => void uploadCover(file)}
          onChange={setForm}
          onCancel={() => { setFormOpen(false); setEditingVenue(null) }}
          onSaveDraft={handleSaveDraft}
          onSaveAndSubmit={() => void saveDraftInternal(true)}
        />
      ) : selectedVenue ? (
        <PartnerVenueSideDetail venue={selectedVenue} saving={saving} onEdit={openEditForm} />
      ) : null}
      </div>
      </div>
    </div>
  )
}
