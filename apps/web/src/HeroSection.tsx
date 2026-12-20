import type { FormEvent } from 'react'

export default function HeroSection({
  query,
  area,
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
  heroTime: string
  loadingVenues: boolean
  apiConnected: boolean
  resultCount: number
  onQueryChange: (value: string) => void
  onAreaChange: (value: string) => void
  onHeroTimeChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <section className="hero">
      <div className="hero-glow" />
      <div className="hero-float hero-float-left">
        <span>✦</span>
        <b>AI gợi ý đúng gu</b>
        <small>Theo dịp & ngân sách</small>
      </div>
      <div className="hero-float hero-float-right">
        <span>✓</span>
        <b>Đặt bàn 19:00</b>
        <small>Xác nhận trong vài phút</small>
      </div>
      <div className="hero-copy">
        <span className="hero-label">Dine local. Feel Vietnam.</span>
        <h1>
          Một chỗ ngồi đẹp.<br />
          <em>Một bữa ăn đáng nhớ.</em>
        </h1>
        <p>Khám phá nhà hàng đúng gu, chọn không gian phù hợp và đặt bàn trong vài phút.</p>
      </div>
      <form className="search-panel" onSubmit={onSubmit}>
        <label className="search-field wide">
          <span>⌕</span>
          <div>
            <small>Bạn muốn ăn gì?</small>
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Tên nhà hàng, món ăn (VD: Phở bò Wagyu, Dimsum)..."
            />
          </div>
        </label>
        <label className="search-field">
          <span>⌖</span>
          <div>
            <small>Khu vực</small>
            <select value={area} onChange={(event) => onAreaChange(event.target.value)}>
              <option>Tất cả khu vực</option>
              <option>Quận 1</option>
              <option>Quận 3</option>
              <option>Quận 5</option>
              <option>Quận 7</option>
              <option>Bình Thạnh</option>
              <option>Phú Nhuận</option>
              <option>Tân Bình</option>
              <option>Thủ Đức</option>
            </select>
          </div>
        </label>
        <label className="search-field">
          <span>◷</span>
          <div>
            <small>Giờ mong muốn</small>
            <input
              type="time"
              aria-label="Giờ mong muốn"
              value={heroTime}
              onChange={(event) => onHeroTimeChange(event.target.value)}
            />
          </div>
        </label>
        <button className="primary-button search-submit" type="submit">
          Tìm bàn
        </button>
      </form>
      <div className="trust-row">
        <span>
          <b>
            {loadingVenues
              ? 'Đang tải danh sách nhà hàng…'
              : apiConnected
                ? `${resultCount} nhà hàng đã duyệt`
                : 'Chưa kết nối được dữ liệu nhà hàng'}
          </b>
        </span>
      </div>
    </section>
  )
}
