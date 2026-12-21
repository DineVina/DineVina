import type { PublicPromotion } from '@dinevina/shared'
import LivePromotionsSection from './LivePromotionsSection'

export function PromoCardsSection({
  onSelectParty,
  onOpenAssistant,
}: {
  onSelectParty: () => void
  onOpenAssistant: () => void
}) {
  return (
    <section id="deals" className="promo-section content-width">
      <article className="promo-card coral" data-reveal>
        <div>
          <span>ƯU ĐÃI ĐẶT BÀN</span>
          <h2>Đi đông, vui hơn.<br />Khám phá quán có ưu đãi</h2>
          <button type="button" onClick={onSelectParty}>Lọc quán có ưu đãi →</button>
        </div>
        <div className="promo-illustration" aria-hidden="true">🍽️</div>
      </article>
      <article className="promo-card dark" data-reveal>
        <div>
          <span>GỢI Ý BỞI DINE AI</span>
          <h2>Chưa biết ăn gì?<br />Kể mình nghe nhé.</h2>
          <button type="button" onClick={onOpenAssistant}>Thử trợ lý AI →</button>
        </div>
        <div className="promo-illustration" aria-hidden="true">✦</div>
      </article>
    </section>
  )
}

export function DealsPromoSection({
  onSelectParty,
  onOpenAssistant,
  onSelectPromotion,
}: {
  onSelectParty: () => void
  onOpenAssistant: () => void
  onSelectPromotion: (promo: PublicPromotion) => void
}) {
  return (
    <>
      <PromoCardsSection onSelectParty={onSelectParty} onOpenAssistant={onOpenAssistant} />
      <LivePromotionsSection onSelectPromotion={onSelectPromotion} />
    </>
  )
}

export function EventCtaSection({ onRequestEvent }: { onRequestEvent: () => void }) {
  return (
    <section id="events" className="event-section">
      <div className="content-width event-inner" data-reveal>
        <div>
          <p className="eyebrow light">Dành cho khoảnh khắc đặc biệt</p>
          <h2>Đặt tiệc không còn là một bài toán khó.</h2>
          <p>Gửi nhu cầu một lần, nhận gợi ý địa điểm phù hợp với số khách, không gian và ngân sách.</p>
          <div className="event-stats">
            <span><b>01</b>Tìm đúng địa điểm</span>
            <span><b>02</b>Gửi yêu cầu tiệc</span>
            <span><b>03</b>Nhà hàng xác nhận</span>
          </div>
        </div>
        <button type="button" className="cream-button" onClick={onRequestEvent}>
          Gửi yêu cầu đặt tiệc
        </button>
      </div>
    </section>
  )
}

export function PartnerCtaSection({ partnerUrl }: { partnerUrl: string }) {
  return (
    <section id="for-partners" className="partner-section content-width" data-reveal>
      <div>
        <p className="eyebrow">DineVina dành cho đối tác</p>
        <h2>Biến bàn trống thành cơ hội mới.</h2>
        <p>Đăng không gian, quản lý thực đơn và tiếp nhận yêu cầu đặt bàn từ đúng nhóm khách hàng.</p>
      </div>
      <a className="outline-button" href={partnerUrl}>
        Trở thành đối tác →
      </a>
    </section>
  )
}
