import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  FALLBACK_DEMO_VENUES,
  PartnerMenuApiError,
  createPartnerDish,
  deletePartnerDish,
  fetchPartnerMenu,
  updatePartnerDish,
} from '@dinevina/shared'
import type {
  PartnerActor,
  PartnerDish,
  PartnerMenuResponse,
  StaffVenueOption,
} from '@dinevina/shared'
import PartnerMenuForm, { EMPTY_DISH_FORM } from './PartnerMenuForm'
import type { DishFormState } from './PartnerMenuForm'

const FALLBACK_CATEGORIES = [
  'Khai vị', 'Món chính', 'Món lẩu', 'Món nướng', 'Hải sản',
  'Món chay', 'Món ăn kèm', 'Tráng miệng', 'Đồ uống', 'Set menu / Combo',
]

export default function PartnerMenu({
  actor,
  venues,
  onNotify,
}: {
  actor: PartnerActor
  venues: StaffVenueOption[]
  onNotify?: (title: string, message: string) => void
}) {
  const managedVenueIds = useMemo(() => actor.venueIds, [actor.venueIds])
  const venueLabelMap = useMemo(() => {
    const source = venues.length > 0 ? venues : FALLBACK_DEMO_VENUES
    return new Map(source.map((v) => [v.id, v.name]))
  }, [venues])

  const [venueId, setVenueId] = useState(managedVenueIds[0] ?? '')
  const [menu, setMenu] = useState<PartnerMenuResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingDish, setEditingDish] = useState<PartnerDish | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<DishFormState>(EMPTY_DISH_FORM)
  const [reloadTick, setReloadTick] = useState(0)

  const refresh = useCallback(() => {
    setReloadTick((v) => v + 1)
  }, [])

  useEffect(() => {
    if (managedVenueIds.length === 0) {
      setVenueId('')
      setMenu(null)
      setLoading(false)
      return
    }
    if (!managedVenueIds.includes(venueId)) {
      setVenueId(managedVenueIds[0])
    }
  }, [managedVenueIds, venueId])

  useEffect(() => {
    if (!venueId) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchPartnerMenu(actor, venueId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setMenu(data)
        setEditingDish((current) => {
          if (!current) return null
          const fresh = data.dishes.find((d) => d.id === current.id)
          if (!fresh) {
            setFormOpen(false)
            return null
          }
          return fresh
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Không tải được thực đơn')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [actor, venueId, reloadTick])

  function openCreateForm() {
    setEditingDish(null)
    setForm({
      ...EMPTY_DISH_FORM,
      category_name: menu?.available_categories[0] || 'Khai vị',
    })
    setFormOpen(true)
    setError('')
    setNotice('')
  }

  function openEditForm(dish: PartnerDish) {
    setEditingDish(dish)
    setForm({
      category_name: dish.category_name,
      name: dish.name,
      description: dish.description,
      price_vnd: String(dish.price_vnd),
      image_url: dish.image_url || '',
      dietary_tags: (dish.dietary_tags || []).join(', '),
      is_signature: Boolean(dish.is_signature),
      is_available: Boolean(dish.is_available),
    })
    setFormOpen(true)
    setError('')
    setNotice('')
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const cleanName = form.name.trim()
    if (!cleanName) {
      setError('Tên món không được để trống.')
      return
    }
    const parsedPrice = Number(form.price_vnd)
    if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
      setError('Giá món phải là số nguyên không âm (≥ 0 VNĐ).')
      return
    }
    const tags = form.dietary_tags
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    const payload = {
      category_name: form.category_name,
      name: cleanName,
      description: form.description.trim(),
      price_vnd: parsedPrice,
      image_url: form.image_url.trim(),
      dietary_tags: tags,
      is_signature: form.is_signature,
      is_available: form.is_available,
      ...(editingDish ? { expected_revision: editingDish.revision } : {}),
    }

    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (editingDish) {
        await updatePartnerDish(actor, venueId, editingDish.id, payload)
        setNotice(`Đã cập nhật món "${cleanName}".`)
        onNotify?.('Đã cập nhật thực đơn', `${cleanName} đã được lưu và hiển thị với khách.`)
      } else {
        await createPartnerDish(actor, venueId, payload)
        setNotice(`Đã thêm món "${cleanName}".`)
        onNotify?.('Đã thêm món mới', `${cleanName} đã xuất hiện trong thực đơn nhà hàng.`)
      }
      setFormOpen(false)
      setEditingDish(null)
      setForm(EMPTY_DISH_FORM)
      refresh()
    } catch (err) {
      const msg =
        err instanceof PartnerMenuApiError && err.code === 'REVISION_CONFLICT'
          ? `${err.message} Hãy tải lại menu trước khi lưu lại.`
          : err instanceof Error
            ? err.message
            : 'Không thể lưu món ăn. Vui lòng thử lại.'
      setError(msg)
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleAvailability(dish: PartnerDish) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await updatePartnerDish(actor, venueId, dish.id, {
        category_name: dish.category_name,
        name: dish.name,
        description: dish.description,
        price_vnd: dish.price_vnd,
        image_url: dish.image_url || '',
        dietary_tags: dish.dietary_tags || [],
        is_signature: Boolean(dish.is_signature),
        is_available: !dish.is_available,
        expected_revision: dish.revision,
      })
      setNotice(
        !dish.is_available
          ? `Đã mở bán lại món "${dish.name}".`
          : `Đã đánh dấu "${dish.name}" là Hết món.`,
      )
      refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trạng thái món')
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmDelete(dish: PartnerDish) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await deletePartnerDish(actor, venueId, dish.id, dish.revision)
      setConfirmDeleteId(null)
      if (editingDish?.id === dish.id) {
        setFormOpen(false)
        setEditingDish(null)
      }
      setNotice(`Đã xóa món "${dish.name}" khỏi thực đơn.`)
      refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được món ăn')
    } finally {
      setSaving(false)
    }
  }

  const baseCategories = menu?.available_categories || FALLBACK_CATEGORIES
  const categoryOptions =
    form.category_name && !baseCategories.includes(form.category_name)
      ? [form.category_name, ...baseCategories]
      : baseCategories

  return (
    <div className="staff-panel partner-menu-panel">
      <div className="staff-header-row">
        <div>
          <h3>Quản lý thực đơn nhà hàng</h3>
          <p className="staff-subtitle">
            Thêm, sửa, xóa món hoặc đánh dấu hết món — thay đổi hiển thị ngay trên trang chi tiết nhà hàng.
          </p>
        </div>
        <div className="partner-menu-actions">
          <button type="button" className="outline-button" onClick={refresh} disabled={loading || saving}>
            Làm mới
          </button>
          <button type="button" className="primary-button small" onClick={openCreateForm} disabled={saving || !venueId}>
            + Thêm món mới
          </button>
        </div>
      </div>

      <div className="staff-scope-box">
        <div className="staff-scope-row">
          <label className="staff-inline-field">
            Nhà hàng đang quản lý
            <select
              value={venueId}
              onChange={(event) => {
                setVenueId(event.target.value)
                setFormOpen(false)
                setEditingDish(null)
                setConfirmDeleteId(null)
                setNotice('')
              }}
            >
              {managedVenueIds.map((id) => (
                <option key={id} value={id}>
                  {venueLabelMap.get(id) ?? id}
                </option>
              ))}
            </select>
          </label>
          {menu && (
            <span className="status-chip confirmed">
              {menu.dishes.length} món · {menu.menu_categories.length} danh mục
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="f7-error" role="alert">
          <span>{error}</span>
          <button type="button" className="outline-button" onClick={refresh}>
            Tải lại
          </button>
        </div>
      )}
      {notice && (
        <div className="workspace-message" role="status">
          {notice}
        </div>
      )}

      {formOpen && (
        <PartnerMenuForm
          editingName={editingDish?.name ?? null}
          form={form}
          categoryOptions={categoryOptions}
          saving={saving}
          onChange={setForm}
          onCancel={() => {
            setFormOpen(false)
            setEditingDish(null)
          }}
          onSubmit={(event) => void handleSubmit(event)}
        />
      )}

      {managedVenueIds.length === 0 ? (
        <div className="empty-inline" role="status">Tài khoản chưa được phân quyền quản lý nhà hàng nào.</div>
      ) : loading ? (
        <div className="empty-inline" role="status">Đang tải thực đơn nhà hàng…</div>
      ) : !menu || menu.menu_categories.length === 0 ? (
        <div className="empty-inline" role="status">Nhà hàng chưa có món ăn nào. Nhấn “+ Thêm món mới” để bắt đầu.</div>
      ) : (
        <div className="menu-category-list">
          {menu.menu_categories.map((cat) => (
            <section className="menu-category-group" key={cat.category_name}>
              <h4 className="menu-category-title">{cat.category_name} ({cat.dishes.length})</h4>
              <div className="record-list compact">
                {cat.dishes.map((dish) => (
                  <article className={!dish.is_available ? 'dish-row unavailable' : 'dish-row'} key={dish.id}>
                    <div className="record-main">
                      <div className="record-title">
                        <h4>{dish.name}</h4>
                        <strong>{dish.price_vnd.toLocaleString('vi-VN')}đ</strong>
                        {dish.is_signature && <span className="dish-badge signature">Món đặc trưng</span>}
                        {!dish.is_available && <span className="status-chip cancelled">Hết món</span>}
                      </div>
                      {dish.description && <p>{dish.description}</p>}
                      {dish.dietary_tags.length > 0 && (
                        <div className="dish-tags">{dish.dietary_tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                      )}
                    </div>
                    <div className="record-actions">
                      <button type="button" className="outline-button" disabled={saving} onClick={() => void handleToggleAvailability(dish)}>
                        {dish.is_available ? 'Đánh dấu hết món' : 'Mở bán lại'}
                      </button>
                      <button type="button" className="outline-button" disabled={saving} onClick={() => openEditForm(dish)}>Sửa</button>
                      {confirmDeleteId === dish.id ? (
                        <>
                          <button type="button" className="primary-button small" disabled={saving} onClick={() => void handleConfirmDelete(dish)}>Xác nhận xóa</button>
                          <button type="button" className="outline-button" disabled={saving} onClick={() => setConfirmDeleteId(null)}>Hủy</button>
                        </>
                      ) : (
                        <button type="button" className="outline-button" disabled={saving} onClick={() => setConfirmDeleteId(dish.id)}>Xóa</button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
