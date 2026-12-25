import { useEffect, useState } from 'react'
import { HOME_PROMOTIONS_PAGE_SIZE, fetchPublicPromotions, requestErrorMessage } from '@dinevina/shared'
import type { PublicPromotion } from '@dinevina/shared'
import { venueCover } from './venueCover'

export default function LivePromotionsSection({
  onSelectPromotion,
}: {
  onSelectPromotion: (promo: PublicPromotion) => void
}) {
  const [items, setItems] = useState<PublicPromotion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchPublicPromotions({ pageSize: HOME_PROMOTIONS_PAGE_SIZE }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setItems(res.items)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setItems([])
          setError(requestErrorMessage(err, 'Không tải được ưu đãi đang áp dụng.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reloadTick])

  return (
    <section className="live-promos-section content-width" aria-labelledby="live-promos-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Khuyến mãi đã kiểm duyệt</p>
          <h2 id="live-promos-heading">Ưu đãi đang có hiệu lực</h2>
          <p>Chỉ hiển thị các chương trình đã được duyệt và còn trong thời hạn áp dụng (giờ Việt Nam).</p>
        </div>
        <span className="result-count">{loading ? 'Đang tải…' : `${items.length} ưu đãi`}</span>
      </div>

      {loading ? (
        <div className="empty-inline" role="status">Đang tải danh sách ưu đãi…</div>
      ) : error ? (
        <div className="empty-inline" role="alert">
          <p>{error}</p>
          <button type="button" className="outline-button" onClick={() => setReloadTick((value) => value + 1)}>Thử lại</button>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-inline" role="status">Hiện chưa có chương trình ưu đãi nào đang trong thời gian hiệu lực.</div>
      ) : (
        <div className="live-promo-grid">
          {items.map((promo) => (
            <article className="live-promo-card" key={promo.id}>
              <div className="live-promo-media">
                <img
                  src={promo.image_url || venueCover({ id: promo.venue_id, image: promo.venue_cover_image, cuisine: promo.venue_cuisine, name: promo.venue_name })}
                  alt={`Ưu đãi ${promo.title} tại ${promo.venue_name}`}
                  loading="lazy"
                />
                {promo.discount_label && (
                  <span className="live-promo-discount">{promo.discount_label}</span>
                )}
              </div>
              <div className="live-promo-body">
                <p className="live-promo-venue">{promo.venue_name} · {promo.venue_district}</p>
                <h3>{promo.title}</h3>
                <div className="live-promo-footer">
                  <span>Hạn dùng: {promo.ends_at_vn}</span>
                  <button
                    type="button"
                    className="detail-link"
                    onClick={() => onSelectPromotion(promo)}
                  >
                    Xem nhà hàng →
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
