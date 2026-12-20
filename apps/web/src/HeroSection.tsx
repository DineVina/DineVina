import type { FormEvent } from 'react'
import '@fontsource/lora/latin-500.css'
import '@fontsource/lora/vietnamese-500.css'
import './home-hero.css'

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
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-copy">
        <span className="hero-label">Ăn ngon gần bạn, trọn vị Việt Nam.</span>
        <h1 id="home-title">
          <span>Một chỗ ngồi đẹp.</span>
          <span className="hero-title-accent">Một bữa ăn đáng nhớ.</span>
        </h1>
        <p>Khám phá nhà hàng đúng gu, chọn không gian phù hợp và đặt bàn trong vài phút.</p>
      </div>
      <form className="search-panel" onSubmit={onSubmit}>
        <label className="search-field wide">
          <span className="search-field-icon" aria-hidden="true">⌕</span>
          <span className="search-field-control">
            <small>Bạn muốn ăn gì?</small>
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Tên nhà hàng, món ăn (VD: Phở bò Wagyu, Dimsum)..."
            />
          </span>
        </label>
        <label className="search-field">
          <span className="search-field-icon" aria-hidden="true">⌖</span>
          <span className="search-field-control">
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
          </span>
        </label>
        <label className="search-field">
          <span className="search-field-icon" aria-hidden="true">◷</span>
          <span className="search-field-control">
            <small>Giờ mong muốn</small>
            <input
              type="time"
              aria-label="Giờ mong muốn"
              value={heroTime}
              onChange={(event) => onHeroTimeChange(event.target.value)}
            />
          </span>
        </label>
        <button className="primary-button search-submit" type="submit">
          Tìm bàn
        </button>
      </form>
      <p className="hero-availability" role="status">
        {loadingVenues
          ? 'Đang tải danh sách nhà hàng…'
          : apiConnected
            ? `${resultCount} nhà hàng đã duyệt`
            : 'Chưa kết nối được dữ liệu nhà hàng'}
      </p>
    </section>
  )
}
