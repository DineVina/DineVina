import { FormEvent, useEffect, useMemo, useState } from 'react'
import {
  DEFAULT_VENUE_CAPACITY,
  PARTNER_DASHBOARD_PAGE_SIZE,
  StaffApiError,
  cancelPartnerBlockedSlot,
  createPartnerBlockedSlot,
  formatBookingDate,
  formatStaffApiError,
  getPartnerAvailabilitySettings,
  getPartnerDashboard,
  savePartnerAvailabilitySettings,
} from '@dinevina/shared'
import type {
  AvailabilitySettings,
  OperatingHour,
  PartnerActor,
  PartnerDashboard,
  StaffVenueOption,
} from '@dinevina/shared'
import PartnerAvailabilityTab from './PartnerAvailabilityTab'
import type { BlockConflictInfo } from './PartnerAvailabilityTab'
import PartnerDashboardTab from './PartnerDashboardTab'

export default function PartnerF7Panel({
  actor,
  venues,
  onBackToQueue,
}: {
  actor: PartnerActor
  venues: StaffVenueOption[]
  onBackToQueue?: () => void
}) {
  const managedVenueIds = useMemo(() => actor.venueIds, [actor.venueIds])
  const venueLabelMap = useMemo(() => new Map(venues.map((v) => [v.id, v.name])), [venues])

  const [venueId, setVenueId] = useState(managedVenueIds[0] ?? '')
  const [tab, setTab] = useState<'dashboard' | 'availability'>('dashboard')
  const [settings, setSettings] = useState<AvailabilitySettings | null>(null)
  const [dashboard, setDashboard] = useState<PartnerDashboard | null>(null)
  const [capacity, setCapacity] = useState(DEFAULT_VENUE_CAPACITY)
  const [hours, setHours] = useState<OperatingHour[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [settingsTick, setSettingsTick] = useState(0)
  const [dashboardTick, setDashboardTick] = useState(0)
  const [blockDate, setBlockDate] = useState('')
  const [blockStart, setBlockStart] = useState('18:00')
  const [blockEnd, setBlockEnd] = useState('19:00')
  const [blockReason, setBlockReason] = useState('')
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [loadingDashboard, setLoadingDashboard] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [staleRevision, setStaleRevision] = useState<number | null>(null)
  const [blockConflict, setBlockConflict] = useState<BlockConflictInfo | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 200)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (managedVenueIds.length === 0) {
      setVenueId('')
      setSettings(null)
      setDashboard(null)
      setLoadingSettings(false)
      setLoadingDashboard(false)
      return
    }
    if (!managedVenueIds.includes(venueId)) {
      setVenueId(managedVenueIds[0])
    }
  }, [managedVenueIds, venueId])

  useEffect(() => {
    if (!venueId) return
    const controller = new AbortController()
    setLoadingSettings(true)
    setError('')
    getPartnerAvailabilitySettings(actor, venueId, controller.signal)
      .then((settingsBody) => {
        if (controller.signal.aborted) return
        setSettings(settingsBody)
        setCapacity(settingsBody.default_slot_capacity)
        setHours(settingsBody.operating_hours)
        setStaleRevision(null)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(formatStaffApiError(err, 'Không tải được cấu hình giờ mở cửa & sức chứa.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSettings(false)
      })
    return () => controller.abort()
  }, [actor, venueId, settingsTick])

  useEffect(() => {
    if (!venueId) return
    const controller = new AbortController()
    setLoadingDashboard(true)
    setError('')
    getPartnerDashboard(
      actor,
      venueId,
      { page, pageSize: PARTNER_DASHBOARD_PAGE_SIZE, status: statusFilter, date: dateFilter, query: debouncedQuery },
      controller.signal,
    )
      .then((dashboardBody) => {
        if (controller.signal.aborted) return
        setDashboard(dashboardBody)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(formatStaffApiError(err, 'Không tải được dữ liệu tổng quan vận hành.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDashboard(false)
      })
    return () => controller.abort()
  }, [actor, venueId, statusFilter, dateFilter, debouncedQuery, page, dashboardTick])

  function refreshAll() {
    setPage(1)
    setStaleRevision(null)
    setBlockConflict(null)
    setSettingsTick((v) => v + 1)
    setDashboardTick((v) => v + 1)
  }

  function updateHour(day: number, patch: Partial<OperatingHour>) {
    setHours((items) =>
      items.map((item) => (item.day_of_week === day ? { ...item, ...patch } : item)),
    )
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault()
    if (!settings || !venueId) return
    setSaving(true)
    setError('')
    setNotice('')
    setStaleRevision(null)
    try {
      const body = await savePartnerAvailabilitySettings(actor, venueId, {
        default_slot_capacity: capacity,
        operating_hours: hours,
        expected_revision: settings.revision,
      })
      setSettings(body)
      setCapacity(body.default_slot_capacity)
      setHours(body.operating_hours)
      setNotice(`Đã lưu cấu hình giờ mở cửa và sức chứa (Phiên bản #${body.revision}).`)
    } catch (err) {
      if (err instanceof StaffApiError && err.detail.code === 'REVISION_CONFLICT') {
        setStaleRevision(err.detail.current_revision ?? settings.revision + 1)
      }
      if (
        err instanceof StaffApiError &&
        err.detail.code === 'CAPACITY_REDUCTION_CONFLICT' &&
        err.detail.conflict
      ) {
        const c = err.detail.conflict
        setError(
          `Không thể giảm sức chứa xuống ${c.proposed_capacity} vì ngày ${formatBookingDate(c.date)} lúc ${c.time} đang giữ ${c.reserved_seats} ghế.`,
        )
      } else {
        setError(formatStaffApiError(err, 'Không lưu được cấu hình'))
      }
    } finally {
      setSaving(false)
    }
  }

  async function createBlock(event: FormEvent) {
    event.preventDefault()
    if (!venueId) return
    if (blockEnd <= blockStart) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    setBlockConflict(null)
    try {
      const body = await createPartnerBlockedSlot(actor, venueId, {
        blocked_date: blockDate,
        start_time: blockStart,
        end_time: blockEnd,
        reason: blockReason,
      })
      setNotice(
        body.affected_pending_reservation_ids?.length
          ? `Đã khóa khung giờ. Cảnh báo: ${body.affected_pending_reservation_ids.length} yêu cầu chờ xác nhận bị ảnh hưởng (không tự động hủy).`
          : 'Đã khóa khung giờ.',
      )
      setBlockReason('')
      setSettingsTick((v) => v + 1)
      setDashboardTick((v) => v + 1)
    } catch (err) {
      const message = formatStaffApiError(err, 'Không tạo được khung giờ khóa')
      if (
        err instanceof StaffApiError &&
        err.detail.code === 'CONFIRMED_RESERVATION_CONFLICT'
      ) {
        setBlockConflict({
          message,
          codes: err.detail.conflicting_reservation_codes ?? [],
          ids: err.detail.conflicting_reservation_ids ?? [],
        })
      }
      setError(message)
    } finally {
      setSaving(false)
    }
  }

  async function cancelBlock(id: string) {
    if (!venueId || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    setBlockConflict(null)
    try {
      await cancelPartnerBlockedSlot(actor, venueId, id)
      setNotice('Đã hủy khung giờ khóa.')
      setSettingsTick((v) => v + 1)
      setDashboardTick((v) => v + 1)
    } catch (err) {
      setError(formatStaffApiError(err, 'Không hủy được khung giờ khóa'))
    } finally {
      setSaving(false)
    }
  }

  const loadingInitial =
    tab === 'dashboard' ? !dashboard && loadingDashboard : !settings && loadingSettings

  return (
    <section className="staff-panel" aria-labelledby="f7-title">
      <div className="f7-toolbar">
        <div className="f7-toolbar-left">
          {onBackToQueue && (
            <button type="button" className="outline-button f7-back-button" onClick={onBackToQueue}>
              ← Quay lại xử lý đặt bàn
            </button>
          )}
          <label>
            Nhà hàng đang quản lý
            <select
              value={venueId}
              onChange={(event) => {
                setVenueId(event.target.value)
                setPage(1)
              }}
            >
              {managedVenueIds.map((id) => (
                <option key={id} value={id}>
                  {venueLabelMap.get(id) ?? id}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="detail-tab-row" role="tablist" aria-label="Chế độ xem vận hành">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'dashboard'}
            className={tab === 'dashboard' ? 'active' : ''}
            onClick={() => setTab('dashboard')}
          >
            Tổng quan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'availability'}
            className={tab === 'availability' ? 'active' : ''}
            onClick={() => setTab('availability')}
          >
            Giờ & sức chứa
          </button>
        </div>
      </div>

      <h2 id="f7-title" className="sr-only">
        Lịch mở cửa & Tổng quan
      </h2>

      {error && (
        <div className="f7-error" role="alert">
          <span>{error}</span>
          <button type="button" className="outline-button" onClick={refreshAll}>
            Thử lại
          </button>
        </div>
      )}
      {notice && (
        <div className="workspace-message" role="status">
          {notice}
        </div>
      )}

      {managedVenueIds.length === 0 ? (
        <div className="f7-empty">
          Tài khoản chưa được phân quyền quản lý nhà hàng nào.
        </div>
      ) : loadingInitial ? (
        <div className="f7-empty" role="status">
          Đang tải dữ liệu vận hành…
        </div>
      ) : error && !dashboard && !settings ? (
        <div className="f7-empty">
          Không có dữ liệu hiển thị. Hãy kiểm tra kết nối và nhấn Thử lại.
        </div>
      ) : tab === 'dashboard' ? (
        <PartnerDashboardTab
          dashboard={dashboard}
          loading={loadingDashboard}
          statusFilter={statusFilter}
          dateFilter={dateFilter}
          query={query}
          page={page}
          onStatusFilterChange={setStatusFilter}
          onDateFilterChange={setDateFilter}
          onQueryChange={setQuery}
          onPageChange={setPage}
          onRefresh={refreshAll}
        />
      ) : (
        <PartnerAvailabilityTab
          settings={settings}
          capacity={capacity}
          hours={hours}
          saving={saving}
          staleRevision={staleRevision}
          blockConflict={blockConflict}
          blockDate={blockDate}
          blockStart={blockStart}
          blockEnd={blockEnd}
          blockReason={blockReason}
          onCapacityChange={setCapacity}
          onHourChange={updateHour}
          onSaveSettings={saveSettings}
          onRefreshLatest={refreshAll}
          onBlockDateChange={setBlockDate}
          onBlockStartChange={setBlockStart}
          onBlockEndChange={setBlockEnd}
          onBlockReasonChange={setBlockReason}
          onCreateBlock={createBlock}
          onCancelBlock={(id) => void cancelBlock(id)}
          onBackToQueue={onBackToQueue}
        />
      )}
    </section>
  )
}
