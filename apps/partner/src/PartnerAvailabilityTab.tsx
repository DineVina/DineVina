import { FormEvent, useState } from 'react'
import { formatBookingDate, formatVnTimestamp, todayInVietnam } from '@dinevina/shared'
import type { AvailabilitySettings, OperatingHour } from '@dinevina/shared'

const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
const timeOptions24h = Array.from({ length: 48 }, (_, index) => {
  const hour = String(Math.floor(index / 2)).padStart(2, '0')
  const minute = index % 2 === 0 ? '00' : '30'
  return `${hour}:${minute}`
})
const timeOptionsFor = (current: string) =>
  !current || timeOptions24h.includes(current)
    ? timeOptions24h
    : [current, ...timeOptions24h].sort()

export type BlockConflictInfo = {
  message: string
  codes: string[]
  ids: string[]
}

export default function PartnerAvailabilityTab({
  settings,
  capacity,
  hours,
  saving,
  staleRevision,
  blockConflict,
  blockDate,
  blockStart,
  blockEnd,
  blockReason,
  onCapacityChange,
  onHourChange,
  onSaveSettings,
  onRefreshLatest,
  onBlockDateChange,
  onBlockStartChange,
  onBlockEndChange,
  onBlockReasonChange,
  onCreateBlock,
  onCancelBlock,
  onBackToQueue,
}: {
  settings: AvailabilitySettings | null
  capacity: number
  hours: OperatingHour[]
  saving: boolean
  staleRevision: number | null
  blockConflict: BlockConflictInfo | null
  blockDate: string
  blockStart: string
  blockEnd: string
  blockReason: string
  onCapacityChange: (next: number) => void
  onHourChange: (day: number, patch: Partial<OperatingHour>) => void
  onSaveSettings: (event: FormEvent) => void
  onRefreshLatest: () => void
  onBlockDateChange: (value: string) => void
  onBlockStartChange: (value: string) => void
  onBlockEndChange: (value: string) => void
  onBlockReasonChange: (value: string) => void
  onCreateBlock: (event: FormEvent) => void
  onCancelBlock: (id: string) => void
  onBackToQueue?: () => void
}) {
  const [showCancelled, setShowCancelled] = useState(false)
  const today = todayInVietnam()

  const allBlocks = settings?.blocked_slots || []
  const activeBlocks = allBlocks.filter((item) => item.status === 'Active')
  const cancelledBlocks = allBlocks.filter((item) => item.status === 'Cancelled')
  const displayedBlocks = showCancelled ? allBlocks : activeBlocks

  const hasInvalidHours = hours.some(
    (row) => row.is_active && row.close_time <= row.open_time,
  )
  const invalidCapacity =
    !Number.isFinite(capacity) ||
    capacity < 1 ||
    (settings ? capacity > settings.max_capacity : false)

  return (
    <div className="f7-body f7-two-column">
      <form className="f7-panel" onSubmit={onSaveSettings}>
        <div className="detail-section-heading">
          <div>
            <h3>Giờ mở cửa & sức chứa</h3>
            <p>Tự động áp dụng cho khung giờ đặt bàn hiển thị với khách hàng.</p>
          </div>
          <span className="staff-badge confirmed">
            Phiên bản #{settings?.revision ?? 1}
          </span>
        </div>

        {settings?.updated_at && (
          <div className="f7-meta-bar">
            <span>Cập nhật gần nhất: {formatVnTimestamp(settings.updated_at)} (giờ VN)</span>
            {settings.updated_by && <span>Bởi: {settings.updated_by}</span>}
          </div>
        )}

        {staleRevision !== null && (
          <div className="f7-conflict-box" role="alert">
            <p>
              Cấu hình vừa được cập nhật sang phiên bản #{staleRevision} ở phiên khác.
              Vui lòng tải lại dữ liệu mới nhất trước khi lưu tiếp.
            </p>
            <button type="button" className="outline-button" onClick={onRefreshLatest}>
              Tải lại cấu hình mới nhất
            </button>
          </div>
        )}

        <label className="f7-capacity">
          Sức chứa mỗi khung 30 phút
          <input
            type="number"
            min={1}
            max={settings?.max_capacity || 999}
            value={capacity}
            aria-invalid={invalidCapacity}
            onChange={(event) => onCapacityChange(Number(event.target.value))}
          />
          <small>
            Sức chứa tối đa của nhà hàng: {settings?.max_capacity ?? '—'} khách
          </small>
        </label>

        <div className="f7-hours">
          {hours.map((row) => {
            const invalidRow = row.is_active && row.close_time <= row.open_time
            return (
              <div
                className={`f7-hour-row${row.is_active ? '' : ' inactive'}${invalidRow ? ' invalid' : ''}`}
                key={row.day_of_week}
              >
                <label>
                  <input
                    type="checkbox"
                    checked={row.is_active}
                    onChange={(event) =>
                      onHourChange(row.day_of_week, { is_active: event.target.checked })
                    }
                  />
                  <span>{dayNames[row.day_of_week]}</span>
                </label>
                {row.is_active ? (
                  <>
                    <select
                      aria-label={`Giờ mở cửa ${dayNames[row.day_of_week]}`}
                      value={row.open_time}
                      onChange={(event) =>
                        onHourChange(row.day_of_week, { open_time: event.target.value })
                      }
                    >
                      {timeOptionsFor(row.open_time).map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                    <span aria-hidden="true">–</span>
                    <select
                      aria-label={`Giờ đóng cửa ${dayNames[row.day_of_week]}`}
                      value={row.close_time}
                      onChange={(event) =>
                        onHourChange(row.day_of_week, { close_time: event.target.value })
                      }
                    >
                      {timeOptionsFor(row.close_time).map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="f7-closed-pill">Đóng cửa cả ngày</span>
                )}
              </div>
            )
          })}
        </div>

        {(hasInvalidHours || invalidCapacity) && (
          <p className="staff-inline-error" role="alert">
            {invalidCapacity
              ? `Sức chứa phải từ 1 đến ${settings?.max_capacity ?? 999} khách.`
              : 'Giờ đóng cửa phải muộn hơn giờ mở cửa ở các ngày đang hoạt động.'}
          </p>
        )}

        <button
          type="submit"
          className="primary-button"
          disabled={saving || hasInvalidHours || invalidCapacity}
        >
          {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
        </button>
      </form>

      <div className="f7-panel">
        <div className="detail-section-heading">
          <div>
            <h3>Khung giờ khóa</h3>
            <p>Không thể khóa khung giờ đang có đơn đặt bàn đã xác nhận.</p>
          </div>
          <span>{activeBlocks.length} đang hoạt động</span>
        </div>

        {blockConflict && (
          <div className="f7-conflict-box" role="alert">
            <p>{blockConflict.message}</p>
            <p className="f7-conflict-meta">
              Đơn đã xác nhận bị trùng ({blockConflict.ids.length}):{' '}
              <code>
                {(blockConflict.codes.length > 0
                  ? blockConflict.codes
                  : blockConflict.ids
                ).join(', ')}
              </code>
            </p>
            {onBackToQueue && (
              <button type="button" className="outline-button" onClick={onBackToQueue}>
                Mở Xử lý đặt bàn để xử lý đơn →
              </button>
            )}
          </div>
        )}

        <form className="f7-block-form" onSubmit={onCreateBlock}>
          <label className="f7-block-field">
            <span>Ngày khóa</span>
            <input
              required
              type="date"
              min={today}
              aria-label="Ngày khóa"
              value={blockDate}
              onChange={(event) => onBlockDateChange(event.target.value)}
            />
          </label>
          <label className="f7-block-field">
            <span>Từ giờ</span>
            <select
              aria-label="Giờ bắt đầu"
              value={blockStart}
              onChange={(event) => onBlockStartChange(event.target.value)}
            >
              {timeOptionsFor(blockStart).map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </label>
          <label className="f7-block-field">
            <span>Đến giờ</span>
            <select
              aria-label="Giờ kết thúc"
              value={blockEnd}
              onChange={(event) => onBlockEndChange(event.target.value)}
            >
              {timeOptionsFor(blockEnd).map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </label>
          <input
            required
            value={blockReason}
            onChange={(event) => onBlockReasonChange(event.target.value)}
            placeholder="Lý do khóa (vd: Bảo trì bếp, Tiệc riêng)"
            aria-label="Lý do khóa"
          />
          <button type="submit" className="primary-button small" disabled={saving}>
            Khóa khung giờ
          </button>
        </form>

        {cancelledBlocks.length > 0 && (
          <label className="f7-block-toggle">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(event) => setShowCancelled(event.target.checked)}
            />
            <span>Hiện lịch sử khung giờ đã hủy ({cancelledBlocks.length})</span>
          </label>
        )}

        <div className="f7-block-list">
          {displayedBlocks.length === 0 ? (
            <div className="empty-inline">Chưa có khung giờ bị khóa.</div>
          ) : (
            displayedBlocks.map((item) => {
              const isActive = item.status === 'Active'
              return (
                <article
                  key={item.id}
                  className={isActive ? '' : 'cancelled'}
                >
                  <div>
                    <div className="record-title">
                      <b>
                        {formatBookingDate(item.blocked_date)} · {item.start_time}–
                        {item.end_time}
                      </b>
                      <span
                        className={`staff-badge ${isActive ? 'declined' : 'muted'}`}
                      >
                        {isActive ? 'Đang khóa' : 'Đã hủy'}
                      </span>
                    </div>
                    <p>{item.reason}</p>
                    {!isActive && item.cancelled_at && (
                      <p>
                        Hủy lúc {formatVnTimestamp(item.cancelled_at)}
                        {item.cancelled_by ? ` bởi ${item.cancelled_by}` : ''}
                      </p>
                    )}
                  </div>
                  {isActive && (
                    <button
                      type="button"
                      className="outline-button"
                      disabled={saving}
                      onClick={() => onCancelBlock(item.id)}
                    >
                      Hủy khóa
                    </button>
                  )}
                </article>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
