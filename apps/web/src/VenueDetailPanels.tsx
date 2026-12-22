import type { MenuCategory, PublicPromotion, Venue } from '@dinevina/shared'

export function OffersPanel({ promotions, loading }: { promotions: PublicPromotion[]; loading: boolean }) {
  return (
    <div>
      <div className="detail-section-heading">
        <div>
          <h3>Ưu đãi đang có hiệu lực</h3>
          <p>Đã kiểm duyệt và còn trong thời gian áp dụng (giờ Việt Nam)</p>
        </div>
        <span>{promotions.length} ưu đãi</span>
      </div>
      {loading && promotions.length === 0 ? (
        <div className="empty-inline" role="status">Đang tải ưu đãi…</div>
      ) : promotions.length === 0 ? (
        <div className="empty-inline" role="status">Nhà hàng hiện chưa có chương trình ưu đãi nào đang áp dụng.</div>
      ) : (
        <div className="promo-detail-list">
          {promotions.map((promo) => (
            <article className="promo-detail-card" key={promo.id}>
              <div className="promo-detail-head">
                <h4>{promo.title}</h4>
                {promo.discount_label && <span className="promo-discount-pill">{promo.discount_label}</span>}
              </div>
              {promo.description && <p className="live-promo-desc">{promo.description}</p>}
              {promo.conditions && (
                <p className="live-promo-conditions"><b>Điều kiện áp dụng:</b> {promo.conditions}</p>
              )}
              <small>Hiệu lực: {promo.starts_at_vn} → {promo.ends_at_vn} (Asia/Ho_Chi_Minh)</small>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

export function MenuPanel({ categories, dishCount, loading }: { categories: MenuCategory[]; dishCount: number; loading: boolean }) {
  return (
    <div>
      <div className="detail-section-heading">
        <div>
          <h3>Thực đơn nhà hàng</h3>
          <p>{loading ? 'Đang tải thực đơn chi tiết…' : 'Cập nhật trực tiếp từ nhà hàng · Giá niêm yết VNĐ'}</p>
        </div>
        <span>{categories.length} danh mục</span>
      </div>
      {loading && dishCount === 0 ? (
        <div className="empty-inline" role="status">Đang tải thực đơn…</div>
      ) : categories.length === 0 ? (
        <div className="empty-inline" role="status">Nhà hàng chưa cập nhật thực đơn.</div>
      ) : (
        <div className="menu-category-list">
          {categories.map((cat) => (
            <section className="menu-category-group" key={cat.category_name}>
              <h4 className="menu-category-title">{cat.category_name}</h4>
              <div className="menu-grid">
                {cat.dishes.map((dish) => (
                  <article className={!dish.is_available ? 'unavailable' : ''} key={dish.id}>
                    <div>
                      <div className="dish-title-row">
                        <h5>{dish.name}</h5>
                        {dish.is_signature && <span className="dish-badge signature">Món đặc trưng</span>}
                      </div>
                      {dish.description && <p>{dish.description}</p>}
                      {dish.dietary_tags && dish.dietary_tags.length > 0 && (
                        <div className="dish-tags">
                          {dish.dietary_tags.map((tag) => <span key={tag}>{tag}</span>)}
                        </div>
                      )}
                    </div>
                    <strong>{dish.price_vnd.toLocaleString('vi-VN')}đ</strong>
                    {!dish.is_available && <span className="dish-unavailable-label">Hết món</span>}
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

export function ReviewsPanel({ venue }: { venue: Venue }) {
  return (
    <div>
      <div className="review-summary">
        <strong>{venue.rating}</strong>
        <div>
          <span aria-hidden="true">★★★★★</span>
          <p>Từ {venue.reviews} lượt đánh giá đã xác minh</p>
        </div>
      </div>
      <div className="review-list">
        <article>
          <div><b>Minh Anh</b><span aria-hidden="true">★★★★★</span></div>
          <p>Không gian đúng mô tả, nhân viên xác nhận bàn nhanh và món ăn vừa vị.</p>
          <small>Đã dùng bữa · 12/10/2026</small>
        </article>
        <article>
          <div><b>Thanh Nam</b><span aria-hidden="true">★★★★★</span></div>
          <p>Đặt bàn thuận tiện, ưu đãi được giải thích rõ ràng.</p>
          <small>Đã dùng bữa · 08/10/2026</small>
          <blockquote>Nhà hàng: Cảm ơn bạn đã lựa chọn chúng tôi!</blockquote>
        </article>
      </div>
    </div>
  )
}
