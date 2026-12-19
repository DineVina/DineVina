import type { EventRequest, NotificationItem } from '@dinevina/shared'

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
