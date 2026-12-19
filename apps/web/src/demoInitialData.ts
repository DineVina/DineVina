import { useEffect } from 'react'
import type { NotificationItem, PublicPromotion, Venue } from '@dinevina/shared'

export const initialNotifications: NotificationItem[] = [
  {
    id: 1,
    title: 'Bàn đã được xác nhận',
    message: 'Sora Sushi Dining xác nhận bàn lúc 19:00 ngày 20/10.',
    read: false,
  },
  {
    id: 2,
    title: 'Đề xuất tiệc mới',
    message: 'Hoàng Gia Lẩu & Nướng đã gửi gói tiệc cho 24 khách.',
    read: false,
  },
]

export function promoToVenue(promo: PublicPromotion): Venue {
  return {
    id: promo.venue_id,
    slug: promo.venue_slug,
    name: promo.venue_name,
    area: promo.venue_district,
    cuisine: promo.venue_cuisine,
    price: '',
    rating: 4.8,
    reviews: 0,
    deal: promo.discount_label,
    image: promo.venue_cover_image,
    tags: [],
    reason: '',
    address: promo.venue_district,
    hours: '',
    phone: '',
    amenities: [],
    description: promo.description,
    activePromotions: [promo],
  }
}

export function useRevealOnScroll(triggerKey: unknown) {
  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>('[data-reveal]')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach((target) => target.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -24px' })

    targets.forEach((target) => observer.observe(target))
    return () => observer.disconnect()
  }, [triggerKey])
}
