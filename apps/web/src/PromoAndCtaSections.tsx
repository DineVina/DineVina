import type { PublicPromotion } from '@dinevina/shared'
import { useT } from './i18n'
import LivePromotionsSection from './LivePromotionsSection'

export function DealsPromoSection({
  onSelectParty,
  onOpenAssistant,
  onSelectPromotion,
}: {
  onSelectParty: () => void
  onOpenAssistant: () => void
  onSelectPromotion: (promo: PublicPromotion) => void
}) {
  const { t } = useT()

  return (
    <>
      <section id="deals" className="promo-section content-width">
        <article className="promo-card coral" data-reveal>
          <div>
            <span>{t('deals.tag')}</span>
            <h2>{t('deals.titleLine1')}<br />{t('deals.titleLine2')}</h2>
            <button type="button" onClick={onSelectParty}>{t('deals.cta')}</button>
          </div>
          <div className="promo-illustration" aria-hidden="true">🍽️</div>
        </article>
        <article className="promo-card dark" data-reveal>
          <div>
            <span>{t('deals.aiTag')}</span>
            <h2>{t('deals.aiTitleLine1')}<br />{t('deals.aiTitleLine2')}</h2>
            <button type="button" onClick={onOpenAssistant}>{t('deals.aiCta')}</button>
          </div>
          <div className="promo-illustration" aria-hidden="true">✦</div>
        </article>
      </section>
      <LivePromotionsSection onSelectPromotion={onSelectPromotion} />
    </>
  )
}

export function EventCtaSection({ onRequestEvent }: { onRequestEvent: () => void }) {
  const { t } = useT()

  return (
    <section id="events" className="event-section">
      <div className="content-width event-inner" data-reveal>
        <div>
          <p className="eyebrow light">{t('eventsCta.eyebrow')}</p>
          <h2>{t('eventsCta.title')}</h2>
          <p>{t('eventsCta.body')}</p>
          <div className="event-stats">
            <span><b>01</b>{t('eventsCta.step1')}</span>
            <span><b>02</b>{t('eventsCta.step2')}</span>
            <span><b>03</b>{t('eventsCta.step3')}</span>
          </div>
        </div>
        <button type="button" className="cream-button" onClick={onRequestEvent}>
          {t('eventsCta.button')}
        </button>
      </div>
    </section>
  )
}

export function PartnerCtaSection({ partnerUrl }: { partnerUrl: string }) {
  const { t } = useT()

  return (
    <section id="for-partners" className="partner-section content-width" data-reveal>
      <div>
        <p className="eyebrow">DineVina for Business</p>
        <h2>{t('partnerCta.title')}</h2>
        <p>{t('partnerCta.body')}</p>
      </div>
      <a className="outline-button" href={partnerUrl}>
        {t('partnerCta.button')}
      </a>
    </section>
  )
}
