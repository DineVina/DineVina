import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  MAX_RESERVATION_PARTY_SIZE,
  RecommendationApiError,
  ReservationDialog,
  fetchRecommendationOptions,
  fetchRecommendations,
  todayInVietnam,
} from '@dinevina/shared'
import type {
  RecommendationF3Fallback,
  RecommendationItem,
  RecommendationOptions,
  RecommendationResponse,
  Venue,
} from '@dinevina/shared'
import GuideAssistant from './GuideAssistant'
import RecommenderResults from './RecommenderResults'
import {
  BUDGET_PRESETS,
  DEFAULT_AMENITIES,
  DEFAULT_CUISINES,
  DEFAULT_DISTRICTS,
  DEFAULT_OCCASIONS,
  QUICK_PROMPTS,
} from './recommenderFallback'

export default function RecommenderModal({
  onClose,
  onBookItem,
  onInspectVenue,
  onApplyF3Fallback,
}: {
  onClose: () => void
  onBookItem: (item: RecommendationItem, date: string, partySize: number) => void
  onInspectVenue: (venue: Venue) => void
  onApplyF3Fallback: (
    filters: RecommendationF3Fallback,
    criteria?: { date?: string; preferredTime?: string },
  ) => void
}) {
  const today = todayInVietnam()
  const [options, setOptions] = useState<RecommendationOptions | null>(null)
  const [naturalQuery, setNaturalQuery] = useState('')
  const [reservedDate, setReservedDate] = useState(today)
  const [reservedTime, setReservedTime] = useState('19:00')
  const [partySize, setPartySize] = useState('4')
  const [district, setDistrict] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [budgetPreset, setBudgetPreset] = useState('all')
  const [occasion, setOccasion] = useState('')
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([])
  const [amenitiesMandatory, setAmenitiesMandatory] = useState(false)
  const [consentGranted, setConsentGranted] = useState(true)

  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [response, setResponse] = useState<RecommendationResponse | null>(null)
  const requestController = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchRecommendationOptions(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setOptions(data)
      })
      .catch(() => {
        // Fallback static defaults already usable in form
      })
    return () => {
      controller.abort()
      requestController.current?.abort()
    }
  }, [])

  function toggleAmenity(label: string) {
    setSelectedAmenities((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    )
  }

  async function runRecommendation(overrideTime?: string) {
    if (loading) return
    const parsedParty = Number(partySize)
    if (!Number.isInteger(parsedParty) || parsedParty < 1 || parsedParty > MAX_RESERVATION_PARTY_SIZE) {
      setErrorMessage(`Số khách phải nằm trong khoảng từ 1 đến ${MAX_RESERVATION_PARTY_SIZE} người.`)
      return
    }
    if (!reservedDate || reservedDate < today) {
      setErrorMessage('Vui lòng chọn ngày ở hiện tại hoặc tương lai.')
      return
    }
    if (!consentGranted) {
      setErrorMessage(
        'Vui lòng tích đồng ý xử lý sở thích phiên để nhận gợi ý, hoặc chuyển sang bộ lọc tìm kiếm F3.',
      )
      return
    }

    const chosenTime = overrideTime ?? reservedTime
    const budget = BUDGET_PRESETS.find((p) => p.id === budgetPreset) ?? BUDGET_PRESETS[0]

    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setLoading(true)
    setErrorMessage('')
    try {
      const data = await fetchRecommendations({
        consent_granted: true,
        party_size: parsedParty,
        reserved_date: reservedDate,
        reserved_time: chosenTime || undefined,
        district: district || undefined,
        cuisine: cuisine || undefined,
        min_budget_vnd: budget.min,
        max_budget_vnd: budget.max,
        occasion: occasion || undefined,
        amenities: amenitiesMandatory ? [] : selectedAmenities,
        mandatory_amenities: amenitiesMandatory ? selectedAmenities : [],
        natural_query: naturalQuery.trim() || undefined,
        limit: 6,
      }, controller.signal)
      if (!controller.signal.aborted) setResponse(data)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof RecommendationApiError) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage(
          'Dịch vụ gợi ý gặp sự cố kết nối. Bạn có thể chuyển sang tìm kiếm F3 bằng bộ lọc thủ công.',
        )
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void runRecommendation()
  }

  const districtOptions = options?.districts ?? DEFAULT_DISTRICTS
  const cuisineOptions = options?.cuisines ?? DEFAULT_CUISINES
  const occasionOptions = options?.occasions ?? DEFAULT_OCCASIONS
  const amenityOptions = options?.amenities.slice(0, 6) ?? DEFAULT_AMENITIES

  return (
    <ReservationDialog
      label="Gợi ý nhà hàng thông minh F9"
      className="feature-modal recommender-modal"
      busy={loading}
      onClose={onClose}
    >
      <header className="feature-modal-header">
        <p className="eyebrow">Dine AI · UC-AI01</p>
        <h2>Gợi ý nhà hàng đúng gu &amp; còn chỗ</h2>
        <p>
          Xếp hạng dựa trên dữ liệu nhà hàng đã duyệt, thực đơn F4 và chỗ trống F7 tại thời điểm tra cứu.
        </p>
      </header>

      <div className="feature-modal-body recommender-body">
        <GuideAssistant />
        <form className="recommender-form" onSubmit={handleSubmit}>
          <div className="recommender-quick-chips" role="group" aria-label="Gợi ý mẫu">
            {QUICK_PROMPTS.map((sample) => (
              <button
                key={sample}
                type="button"
                className="outline-button small"
                onClick={() => setNaturalQuery(sample)}
              >
                ✦ {sample}
              </button>
            ))}
          </div>

          <label className="recommender-field-full">
            <span>Mô tả nhu cầu bằng một câu (tùy chọn)</span>
            <input
              type="text"
              maxLength={400}
              value={naturalQuery}
              onChange={(event) => setNaturalQuery(event.target.value)}
              placeholder="VD: Tối 19:00 đi ăn sinh nhật 8 người ở Quận 1 tầm 300k có phòng riêng"
            />
          </label>

          <div className="recommender-grid">
            <label>
              <span>Ngày dự kiến</span>
              <input
                type="date"
                required
                min={today}
                value={reservedDate}
                onChange={(event) => setReservedDate(event.target.value)}
              />
            </label>
            <label>
              <span>Giờ mong muốn</span>
              <input
                type="time"
                value={reservedTime}
                onChange={(event) => setReservedTime(event.target.value)}
              />
            </label>
            <label>
              <span>Số khách</span>
              <input
                type="number"
                required
                min={1}
                max={MAX_RESERVATION_PARTY_SIZE}
                value={partySize}
                onChange={(event) => setPartySize(event.target.value)}
              />
            </label>
            <label>
              <span>Khu vực</span>
              <select value={district} onChange={(event) => setDistrict(event.target.value)}>
                <option value="">Tất cả khu vực</option>
                {districtOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Ẩm thực</span>
              <select value={cuisine} onChange={(event) => setCuisine(event.target.value)}>
                <option value="">Mọi phong cách</option>
                {cuisineOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Ngân sách / khách</span>
              <select value={budgetPreset} onChange={(event) => setBudgetPreset(event.target.value)}>
                {BUDGET_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>{preset.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Dịp dùng bữa</span>
              <select value={occasion} onChange={(event) => setOccasion(event.target.value)}>
                <option value="">Không giới hạn dịp</option>
                {occasionOptions.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className="recommender-amenities">
            <legend>Tiện ích mong muốn</legend>
            <div className="recommender-amenity-list">
              {amenityOptions.map((item) => {
                const active = selectedAmenities.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    className={`recommender-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleAmenity(item)}
                  >
                    {active ? '✓ ' : ''}{item}
                  </button>
                )
              })}
            </div>
            <label className="recommender-checkbox">
              <input
                type="checkbox"
                checked={amenitiesMandatory}
                onChange={(event) => setAmenitiesMandatory(event.target.checked)}
              />
              <span>Xem các tiện ích đã chọn là điều kiện bắt buộc</span>
            </label>
          </fieldset>

          <label className="recommender-checkbox recommender-consent">
            <input
              type="checkbox"
              checked={consentGranted}
              onChange={(event) => {
                setConsentGranted(event.target.checked)
                if (event.target.checked) setErrorMessage('')
              }}
            />
            <span>
              Tôi đồng ý để DineVina xử lý các tiêu chí trên trong phiên hiện tại nhằm xếp hạng gợi ý (không lưu lịch sử định danh).
            </span>
          </label>

          {errorMessage && (
            <p className="reservation-error" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="recommender-submit-row">
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? 'Đang xếp hạng nhà hàng…' : 'Nhận gợi ý ngay'}
            </button>
            <button
              type="button"
              className="outline-button"
              onClick={() =>
                onApplyF3Fallback({
                  q: naturalQuery.trim() || null,
                  district: district || null,
                  cuisine: cuisine || null,
                  min_budget: BUDGET_PRESETS.find((p) => p.id === budgetPreset)?.min ?? null,
                  max_budget: BUDGET_PRESETS.find((p) => p.id === budgetPreset)?.max ?? null,
                  party_size: Number(partySize) || 2,
                  amenity: selectedAmenities[0] ?? null,
                }, { date: reservedDate || undefined, preferredTime: reservedTime || '' })
              }
            >
              Dùng bộ lọc F3 thông thường
            </button>
          </div>
        </form>

        {response && (
          <RecommenderResults
            response={response}
            loading={loading}
            onBookItem={onBookItem}
            onInspectVenue={onInspectVenue}
            onSelectSuggestedTime={(slotTime) => {
              setReservedTime(slotTime)
              void runRecommendation(slotTime)
            }}
            onApplyF3Fallback={onApplyF3Fallback}
          />
        )}
      </div>
    </ReservationDialog>
  )
}
