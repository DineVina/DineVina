import { useEffect, useState } from 'react'
import { apiFetch } from '@dinevina/shared'

const hours = Array.from({ length: 24 }, (_, value) => String(value).padStart(2, '0'))
const minutes = Array.from({ length: 60 }, (_, value) => String(value).padStart(2, '0'))

export function OpeningHoursFields({ start, end, onChange }: {
  start: string
  end: string
  onChange: (start: string, end: string) => void
}) {
  const [startHour = '', startMinute = ''] = start.split(':')
  const [endHour = '', endMinute = ''] = end.split(':')

  function changeStart(hour: string, minute: string) {
    const next = hour ? `${hour}:${hour === '23' && minute === '59' ? '58' : minute || '00'}` : ''
    onChange(next, next && end > next ? end : '')
  }

  function changeEnd(hour: string, minute: string) {
    if (!hour) return onChange(start, '')
    const firstMinute = minutes.find((item) => `${hour}:${item}` > start)
    if (!firstMinute) return
    const nextMinute = minute && `${hour}:${minute}` > start ? minute : firstMinute
    onChange(start, `${hour}:${nextMinute}`)
  }

  return (
    <div className="onboard-opening-hours" role="group" aria-labelledby="onboard-hours-label">
      <span id="onboard-hours-label">Giờ mở cửa *</span>
      <div className="onboard-hours-row">
        <div><span>Từ</span><div className="onboard-time-columns">
          <select aria-label="Giờ mở cửa từ - giờ" value={startHour} onChange={(e) => changeStart(e.target.value, startMinute)}>
            <option value="">Giờ</option>
            {hours.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
          </select>
          <select aria-label="Giờ mở cửa từ - phút" value={startMinute} disabled={!startHour} onChange={(e) => changeStart(startHour, e.target.value)}>
            {minutes.map((minute) => <option key={minute} value={minute} disabled={startHour === '23' && minute === '59'}>{minute}</option>)}
          </select>
        </div></div>
        <div><span>Đến</span><div className="onboard-time-columns">
          <select aria-label="Giờ mở cửa đến - giờ" value={endHour} disabled={!start} onChange={(e) => changeEnd(e.target.value, endMinute)}>
            <option value="">Giờ</option>
            {hours.map((hour) => <option key={hour} value={hour} disabled={`${hour}:59` <= start}>{hour}</option>)}
          </select>
          <select aria-label="Giờ mở cửa đến - phút" value={endMinute} disabled={!endHour} onChange={(e) => changeEnd(endHour, e.target.value)}>
            {minutes.map((minute) => <option key={minute} value={minute} disabled={`${endHour}:${minute}` <= start}>{minute}</option>)}
          </select>
        </div></div>
      </div>
    </div>
  )
}

export function AmenitiesField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [amenities, setAmenities] = useState<string[]>([])
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setStatus('loading')
    apiFetch('/api/venues/filters', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load amenities')
        const data: { amenities?: unknown } = await response.json()
        if (!Array.isArray(data.amenities) || !data.amenities.every((item) => typeof item === 'string')) {
          throw new Error('Invalid amenities')
        }
        setAmenities(data.amenities)
        setStatus('ready')
      })
      .catch(() => { if (!controller.signal.aborted) setStatus('error') })
    return () => controller.abort()
  }, [retry])

  const selected = value.split(',').map((item) => item.trim()).filter(Boolean)
  const legacy = status === 'ready' ? selected.filter((item) => !amenities.includes(item)) : selected
  const options = [...amenities, ...legacy]

  function toggle(item: string, checked: boolean) {
    onChange((checked ? [...selected, item] : selected.filter((current) => current !== item)).join(', '))
  }

  return (
    <div className="onboard-amenities">
      <span>Tiện ích</span>
      <details>
        <summary>{selected.length ? `Đã chọn ${selected.length} tiện ích` : 'Chọn tiện ích'}</summary>
        <div className="onboard-amenity-options">
          {status === 'loading' && <span role="status">Đang tải danh sách tiện ích…</span>}
          {status === 'error' && <div role="alert">Không tải được danh sách tiện ích. <button type="button" onClick={() => setRetry((n) => n + 1)}>Thử lại</button></div>}
          {status === 'ready' && options.length === 0 && <span>Chưa có tiện ích để chọn.</span>}
          {options.map((item) => (
            <label key={item}>
              <input type="checkbox" checked={selected.includes(item)} onChange={(e) => toggle(item, e.target.checked)} />
              <span>{item}{legacy.includes(item) ? ' (đã lưu)' : ''}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  )
}
