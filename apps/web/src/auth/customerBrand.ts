import { authIcons } from '@dinevina/shared'
import type { AuthPerk } from '@dinevina/shared'

const PERKS: AuthPerk[] = [
  { icon: authIcons.sparkles, text: 'AI gợi ý nhà hàng theo gu & ngân sách' },
  { icon: authIcons.calendarClock, text: 'Đặt bàn, nhận xác nhận trong vài phút' },
  { icon: authIcons.partyPopper, text: 'Gửi yêu cầu tiệc, nhận đề xuất từ nhà hàng' },
]

/** Brand panel shared by the customer full-page auth screens (Figma C-login, C-reset). */
export function customerBrand(path: string) {
  return {
    overline: 'Ăn ngon gần bạn, trọn vị Việt Nam.',
    title: 'Một chỗ ngồi đẹp.',
    emphasis: 'Một bữa ăn đáng nhớ.',
    description: 'Đăng nhập để đặt bàn, theo dõi trạng thái xác nhận và gửi yêu cầu tiệc. Bạn vẫn có thể khám phá nhà hàng mà không cần tài khoản.',
    perks: PERKS,
    footer: { kind: 'url' as const, text: `dinevina.vn${path}` },
  }
}
