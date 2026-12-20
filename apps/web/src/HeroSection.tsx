import type { FormEvent } from 'react'
import { pickOptionLabel } from '@dinevina/shared'
import type { FilterOptionItem } from '@dinevina/shared'
import { useT } from './i18n'

export default function HeroSection({
  query,
  area,
  districtOptions,
  heroTime,
  loadingVenues,
  apiConnected,
  resultCount,
  onQueryChange,
  onAreaChange,
  onHeroTimeChange,
  onSubmit,
}: {
  query: string
  area: string
  districtOptions: FilterOptionItem[]
  heroTime: string
  loadingVenues: boolean
  apiConnected: boolean
  resultCount: number
  onQueryChange: (value: string) => void
  onAreaChange: (value: string) => void
  onHeroTimeChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const { locale, t } = useT()

  return (
    <section className="hero">
      <div className="hero-glow" />
      <div className="hero-float hero-float-left">
        <span aria-hidden="true">✦</span>
        <b>{t('hero.floatLeftTitle')}</b>
        <small>{t('hero.floatLeftSub')}</small>
      </div>
      <div className="hero-float hero-float-right">
        <span aria-hidden="true">✓</span>
        <b>{t('hero.floatRightTitle')}</b>
        <small>{t('hero.floatRightSub')}</small>
      </div>
      <div className="hero-copy">
        <span className="hero-label">Dine local. Feel Vietnam.</span>
        <h1>
          {t('hero.titleLine1')}<br />
          <em>{t('hero.titleLine2')}</em>
        </h1>
        <p>{t('hero.subtitle')}</p>
      </div>
      <form className="search-panel" onSubmit={onSubmit}>
        <label className="search-field wide">
          <span aria-hidden="true">⌕</span>
          <div>
            <small>{t('hero.searchLabel')}</small>
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t('hero.searchPlaceholder')}
            />
          </div>
        </label>
        <label className="search-field">
          <span aria-hidden="true">⌖</span>
          <div>
            <small>{t('hero.areaLabel')}</small>
            <select aria-label={t('hero.areaLabel')} value={area} onChange={(event) => onAreaChange(event.target.value)}>
              <option value="">{t('filter.allAreas')}</option>
              {districtOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{pickOptionLabel(opt, locale)}</option>
              ))}
            </select>
          </div>
        </label>
        <label className="search-field">
          <span aria-hidden="true">◷</span>
          <div>
            <small>{t('hero.timeLabel')}</small>
            <input
              type="time"
              aria-label={t('hero.timeLabel')}
              value={heroTime}
              onChange={(event) => onHeroTimeChange(event.target.value)}
            />
          </div>
        </label>
        <button className="primary-button search-submit" type="submit">
          {t('hero.submit')}
        </button>
      </form>
      <div className="trust-row">
        <span>
          <b>
            {loadingVenues
              ? t('hero.loading')
              : apiConnected
                ? t('hero.approvedCount', { count: resultCount })
                : t('hero.disconnected')}
          </b>
        </span>
      </div>
    </section>
  )
}
