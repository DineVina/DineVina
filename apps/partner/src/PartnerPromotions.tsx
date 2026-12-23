import { useCallback, useEffect, useMemo, useState } from 'react'
import { PartnerPromotionSideDetail } from './PartnerSideDetails'
import type { FormEvent } from 'react'
import {
  createPartnerPromotionDraft,
  defaultPromoWindowVn,
  fetchPartnerPromotions,
  formatStaffApiError,
  submitPartnerPromotion,
  toVnDatetimeLocal,
  updatePartnerPromotion,
  withdrawPartnerPromotion,
} from '@dinevina/shared'
import type { PartnerActor, StaffPromotion, StaffVenueOption } from '@dinevina/shared'
import PartnerPromotionCard from './PartnerPromotionCard'
import PartnerPromotionForm from './PartnerPromotionForm'
import type { PromotionFormState } from './PartnerPromotionForm'

export default function PartnerPromotions({
  actor,
  venues,
  onNotify,
}: {
  actor: PartnerActor
  venues: StaffVenueOption[]
  onNotify?: (title: string, msg: string) => void
}) {
  const ownedVenues = useMemo(() => {
    const names = new Map(venues.map((venue) => [venue.id, venue.name]))
    return actor.venueIds.map((id) => ({ id, name: names.get(id) ?? id }))
  }, [actor.venueIds, venues])

  const [venueId, setVenueId] = useState(ownedVenues[0]?.id || '')
  const [statusFilter, setStatusFilter] = useState('all')
  const [items, setItems] = useState<StaffPromotion[]>([])
  const [venueStatus, setVenueStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingPromo, setEditingPromo] = useState<StaffPromotion | null>(null)
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [form, setForm] = useState<PromotionFormState>(() => {
    const win = defaultPromoWindowVn()
    return {
      kind: 'promotion',
      title: '',
      description: '',
      discount_type: 'percent',
      discount_value: '15',
      conditions: '',
      image_url: '',
      starts_at: win.startsAt,
      ends_at: win.endsAt,
    }
  })

  useEffect(() => {
    if (ownedVenues.length === 0) {
      setVenueId('')
      setItems([])
      setVenueStatus('')
      setLoading(false)
      return
    }
    if (!ownedVenues.some((v) => v.id === venueId)) {
      setVenueId(ownedVenues[0].id)
    }
  }, [ownedVenues, venueId])

  const refresh = useCallback(() => setReloadTick((v) => v + 1), [])

  useEffect(() => {
    if (!venueId) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchPartnerPromotions(actor, venueId, statusFilter, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return
        setItems(res.items)
        setVenueStatus(res.venue_status)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setItems([])
        setError(formatStaffApiError(err, 'Không tải được danh sách khuyến mãi.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [actor, venueId, statusFilter, reloadTick])

  function openCreateForm() {
    const win = defaultPromoWindowVn()
    setEditingPromo(null)
    setForm({
      kind: 'promotion',
      title: '',
      description: '',
      discount_type: 'percent',
      discount_value: '15',
      conditions: '',
      image_url: '',
      starts_at: win.startsAt,
      ends_at: win.endsAt,
    })
    setFormOpen(true)
    setError('')
    setNotice('')
  }

  function openEditForm(promo: StaffPromotion) {
    const rev = promo.latest_revision
    setEditingPromo(promo)
    setForm({
      kind: rev.kind,
      title: rev.title,
      description: rev.description,
      discount_type: rev.discount_type,
      discount_value: String(rev.discount_value),
      conditions: rev.conditions,
      image_url: rev.image_url || '',
      starts_at: toVnDatetimeLocal(rev.starts_at),
      ends_at: toVnDatetimeLocal(rev.ends_at),
    })
    setFormOpen(true)
    setError('')
    setNotice('')
  }

  async function handleSaveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTitle = form.title.trim()
    if (!cleanTitle) {
      setError('Tiêu đề khuyến mãi không được để trống.')
      return
    }
    const parsedDiscount = form.discount_type === 'none' ? 0 : Number(form.discount_value)
    if (!Number.isInteger(parsedDiscount) || parsedDiscount < 0) {
      setError('Mức giảm phải là số nguyên không âm.')
      return
    }
    if (form.starts_at >= form.ends_at) {
      setError('Thời điểm kết thúc phải sau thời điểm bắt đầu.')
      return
    }

    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = {
        kind: form.kind,
        title: cleanTitle,
        description: form.description.trim(),
        discount_type: form.discount_type,
        discount_value: parsedDiscount,
        conditions: form.conditions.trim(),
        image_url: form.image_url.trim(),
        starts_at: form.starts_at,
        ends_at: form.ends_at,
        ...(editingPromo ? { expected_revision: editingPromo.latest_revision.revision_number } : {}),
      }
      if (editingPromo) {
        await updatePartnerPromotion(actor, venueId, editingPromo.id, payload)
        setNotice(`Đã lưu bản nháp chỉnh sửa cho "${cleanTitle}". Hãy bấm "Gửi duyệt" để quản trị viên kiểm tra.`)
        onNotify?.('Đã lưu bản nháp khuyến mãi', cleanTitle)
      } else {
        await createPartnerPromotionDraft(actor, venueId, payload)
        setNotice(`Đã tạo bản nháp "${cleanTitle}". Hãy bấm "Gửi duyệt" để gửi lên quản trị viên.`)
        onNotify?.('Đã tạo bản nháp khuyến mãi', cleanTitle)
      }
      setFormOpen(false)
      setEditingPromo(null)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không lưu được bản nháp khuyến mãi.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleSubmitReview(promo: StaffPromotion) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await submitPartnerPromotion(actor, venueId, promo.id, promo.latest_revision.revision_number)
      setNotice(`Đã gửi "${promo.latest_revision.title}" lên hàng chờ quản trị viên duyệt.`)
      onNotify?.('Đã gửi duyệt khuyến mãi', promo.latest_revision.title)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không gửi duyệt được khuyến mãi.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleWithdraw(promo: StaffPromotion) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await withdrawPartnerPromotion(actor, venueId, promo.id, 'Đối tác chủ động rút chương trình.')
      setConfirmWithdrawId(null)
      setNotice(`Đã rút khuyến mãi "${promo.latest_revision.title}" khỏi hiển thị công khai.`)
      refresh()
    } catch (err) {
      setError(formatStaffApiError(err, 'Không rút được khuyến mãi.'))
    } finally {
      setSaving(false)
    }
  }

  const selectedPromo = items.find((promo) => promo.id === selectedId) ?? items[0] ?? null

  return (
    <div className="staff-panel">
      <div className="staff-header-row">
        <div>
          <h3>Khuyến mãi & nội dung nhà hàng</h3>
          <p className="staff-subtitle">
            Tạo bản nháp, gửi duyệt lên quản trị viên và theo dõi phản hồi kiểm duyệt.
          </p>
        </div>
        <div className="partner-menu-actions">
          <button type="button" className="outline-button" onClick={refresh} disabled={loading || saving}>
            Làm mới
          </button>
          <button type="button" className="primary-button small" onClick={openCreateForm} disabled={saving || !venueId}>
            + Tạo khuyến mãi nháp
          </button>
        </div>
      </div>

      <div className="staff-filter-bar">
        <label>
          <span>Nhà hàng quản lý</span>
          <select
            value={venueId}
            onChange={(e) => {
              setVenueId(e.target.value)
              setFormOpen(false)
              setEditingPromo(null)
              setConfirmWithdrawId(null)
            }}
          >
            {ownedVenues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Trạng thái</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setConfirmWithdrawId(null)
            }}
          >
            <option value="all">Tất cả</option>
            <option value="draft">Bản nháp</option>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Bị từ chối</option>
            <option value="withdrawn">Đã rút</option>
            <option value="suspended">Tạm ngưng</option>
          </select>
        </label>
        {venueStatus && venueStatus !== 'approved' && (
          <span className="status-chip pending">Nhà hàng chưa công khai ({venueStatus})</span>
        )}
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
        <div className="empty-inline" role="status">Đang tải danh sách khuyến mãi…</div>
      ) : error && !items.length ? null : items.length === 0 ? (
        <div className="empty-inline" role="status">Chưa có khuyến mãi nào ở bộ lọc này. Nhấn “+ Tạo khuyến mãi nháp” để bắt đầu.</div>
      ) : (
        <div className="promo-card-stack pv2-list-card">
          {items.map((promo) => (
            <PartnerPromotionCard
              key={promo.id}
              promo={promo}
              saving={saving}
              selected={!formOpen && promo.id === selectedPromo?.id}
              onSelect={(target) => { setSelectedId(target.id); setFormOpen(false); setEditingPromo(null) }}
              confirmWithdrawId={confirmWithdrawId}
              onEdit={openEditForm}
              onSubmitReview={(target) => void handleSubmitReview(target)}
              onRequestWithdraw={setConfirmWithdrawId}
              onConfirmWithdraw={(target) => void handleWithdraw(target)}
              onCancelWithdraw={() => setConfirmWithdrawId(null)}
            />
          ))}
        </div>
      )}
      </div>

      <div className="pv2-split-side">
      {formOpen ? (
        <PartnerPromotionForm
          editingTitle={editingPromo?.latest_revision.title ?? null}
          hasPublishedVersion={Boolean(editingPromo?.has_published_version)}
          form={form}
          saving={saving}
          onChange={setForm}
          onCancel={() => { setFormOpen(false); setEditingPromo(null) }}
          onSubmit={(e) => void handleSaveDraft(e)}
        />
      ) : selectedPromo ? (
        <PartnerPromotionSideDetail promo={selectedPromo} saving={saving} onEdit={openEditForm} />
      ) : null}
      </div>
      </div>
    </div>
  )
}
