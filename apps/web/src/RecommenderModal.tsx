import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  RecommendationApiError,
  ReservationDialog,
  fetchRecommendationOptions,
  fetchRecommendations,
  localizeAmenity,
  localizeCuisine,
  localizeDistrict,
  localizeOccasion,
  pickOptionLabel,
  todayInVietnam,
} from '@dinevina/shared'
import type {
  FilterOptionItem,
  RecommendationF3Fallback,
  RecommendationItem,
  RecommendationOptions,
  RecommendationResponse,
  Venue,
} from '@dinevina/shared'
import { useT } from './i18n'
import RecommenderResults from './RecommenderResults'
import {
  BUDGET_PRESETS,
  DEFAULT_AMENITIES,
  DEFAULT_CUISINES,
  DEFAULT_DISTRICTS,
  DEFAULT_OCCASIONS,
  QUICK_PROMPTS_BY_LOCALE,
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
  onApplyF3Fallback: (filters: RecommendationF3Fallback) => void
}) {
  const { locale, t } = useT()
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

  useEffect(() => {
    const controller = new AbortController()
    fetchRecommendationOptions(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setOptions(data) })
      .catch(() => { /* Defaults remain usable if options fail */ })
    return () => controller.abort()
  }, [])

  const toggleAmenity = (value: string) =>
    setSelectedAmenities((prev) => prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value])

  async function runRecommendation(overrideTime?: string) {
    const parsedParty = Number(partySize)
    if (!Number.isInteger(parsedParty) || parsedParty < 1 || parsedParty > 50) { setErrorMessage(t('rec.errParty')); return }
    if (!reservedDate || reservedDate < today) { setErrorMessage(t('rec.errDate')); return }
    if (!consentGranted) { setErrorMessage(t('rec.errConsent')); return }

    const chosenTime = overrideTime ?? reservedTime
    const budget = BUDGET_PRESETS.find((p) => p.id === budgetPreset) ?? BUDGET_PRESETS[0]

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
      })
      setResponse(data)
    } catch (error) {
      setErrorMessage(error instanceof RecommendationApiError ? error.message : t('rec.errNetwork'))
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void runRecommendation()
  }

  const asFacetList = (
    structured: FilterOptionItem[] | undefined,
    legacy: string[] | undefined,
    fallback: string[],
    localizer: (v: string) => string,
  ): Array<{ value: string; label: string }> => {
    if (structured && structured.length > 0) {
      return structured.map((opt) => ({ value: opt.label_vi, label: pickOptionLabel(opt, locale) }))
    }
    const list = legacy && legacy.length > 0 ? legacy : fallback
    return list.map((item) => ({ value: item, label: localizer(item) }))
  }

  const districtOptions = asFacetList(options?.district_options, options?.districts, DEFAULT_DISTRICTS, (v) => localizeDistrict(v, locale))
  const cuisineOptions = asFacetList(options?.cuisine_options, options?.cuisines, DEFAULT_CUISINES, (v) => localizeCuisine(v, locale))
  const amenityOptions = asFacetList(options?.amenity_options, options?.amenities, DEFAULT_AMENITIES, (v) => localizeAmenity(v, locale)).slice(0, 6)
  const occasionOptions = options?.occasions ?? DEFAULT_OCCASIONS
  const quickPrompts = QUICK_PROMPTS_BY_LOCALE[locale]

  return (
    <ReservationDialog label={t('rec.dialogLabel')} className="feature-modal recommender-modal" busy={loading} onClose={onClose}>
      <header className="feature-modal-header">
        <p className="eyebrow">Dine AI · UC-AI01</p>
        <h2>{t('rec.title')}</h2>
        <p>{t('rec.subtitle')}</p>
      </header>

      <div className="feature-modal-body recommender-body">
        <form className="recommender-form" onSubmit={handleSubmit}>
          <div className="recommender-quick-chips" role="group" aria-label={t('rec.quickChipsLabel')}>
            {quickPrompts.map((sample) => (
              <button key={sample} type="button" className="outline-button small" onClick={() => setNaturalQuery(sample)}>
                ✦ {sample}
              </button>
            ))}
          </div>

          <label className="recommender-field-full">
            <span>{t('rec.queryLabel')}</span>
            <input type="text" maxLength={400} value={naturalQuery} onChange={(event) => setNaturalQuery(event.target.value)} placeholder={t('rec.queryPlaceholder')} />
          </label>

          <div className="recommender-grid">
            <label>
              <span>{t('rec.date')}</span>
              <input type="date" required min={today} value={reservedDate} onChange={(event) => setReservedDate(event.target.value)} />
            </label>
            <label>
              <span>{t('rec.time')}</span>
              <input type="time" value={reservedTime} onChange={(event) => setReservedTime(event.target.value)} />
            </label>
            <label>
              <span>{t('rec.guests')}</span>
              <input type="number" required min={1} max={50} value={partySize} onChange={(event) => setPartySize(event.target.value)} />
            </label>
            <label>
              <span>{t('rec.district')}</span>
              <select value={district} onChange={(event) => setDistrict(event.target.value)}>
                <option value="">{t('rec.allDistricts')}</option>
                {districtOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label>
              <span>{t('rec.cuisine')}</span>
              <select value={cuisine} onChange={(event) => setCuisine(event.target.value)}>
                <option value="">{t('rec.allCuisines')}</option>
                {cuisineOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label>
              <span>{t('rec.budget')}</span>
              <select value={budgetPreset} onChange={(event) => setBudgetPreset(event.target.value)}>
                {BUDGET_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{t(preset.labelKey)}</option>)}
              </select>
            </label>
            <label>
              <span>{t('rec.occasion')}</span>
              <select value={occasion} onChange={(event) => setOccasion(event.target.value)}>
                <option value="">{t('rec.allOccasions')}</option>
                {occasionOptions.map((item) => <option key={item} value={item}>{localizeOccasion(item, locale)}</option>)}
              </select>
            </label>
          </div>

          <fieldset className="recommender-amenities">
            <legend>{t('rec.amenitiesLegend')}</legend>
            <div className="recommender-amenity-list">
              {amenityOptions.map((item) => {
                const active = selectedAmenities.includes(item.value)
                return (
                  <button key={item.value} type="button" aria-pressed={active} className={`recommender-chip ${active ? 'active' : ''}`} onClick={() => toggleAmenity(item.value)}>
                    {active ? '✓ ' : ''}{item.label}
                  </button>
                )
              })}
            </div>
            <label className="recommender-checkbox">
              <input type="checkbox" checked={amenitiesMandatory} onChange={(event) => setAmenitiesMandatory(event.target.checked)} />
              <span>{t('rec.amenitiesMandatory')}</span>
            </label>
          </fieldset>

          <label className="recommender-checkbox recommender-consent">
            <input type="checkbox" checked={consentGranted} onChange={(event) => { setConsentGranted(event.target.checked); if (event.target.checked) setErrorMessage('') }} />
            <span>{t('rec.consent')}</span>
          </label>

          {errorMessage && <p className="reservation-error" role="alert">{errorMessage}</p>}

          <div className="recommender-submit-row">
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? t('rec.submitting') : t('rec.submit')}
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
                })
              }
            >
              {t('rec.useF3')}
            </button>
          </div>
        </form>

        {response && (
          <RecommenderResults
            response={response}
            onBookItem={onBookItem}
            onInspectVenue={onInspectVenue}
            onSelectSuggestedTime={(slotTime) => { setReservedTime(slotTime); void runRecommendation(slotTime) }}
            onApplyF3Fallback={onApplyF3Fallback}
          />
        )}
      </div>
    </ReservationDialog>
  )
}
