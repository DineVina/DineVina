import { useEffect } from 'react'
import type { EventRequest, NotificationItem, PublicPromotion, Venue } from '@dinevina/shared'

export const initialEventRequests: EventRequest[] = [
  {
    id: 1,
    venueName: 'Hoàng Gia Lẩu & Nướng Than Hoa',
    occasion: 'Sinh nhật',
    date: '2026-11-26',
    guests: '24',
    budget: '10–20 triệu',
    needs: 'Phòng VIP & máy chiếu',
    status: 'Đã gửi đề xuất',
    messages: [
      'Bạn: Cần không gian riêng cho 24 khách.',
      'Nhà hàng: Đã gửi gói 14,8 triệu gồm menu và phòng VIP.',
    ],
  },
]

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
    image: promo.venue_cover_image || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=85',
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
