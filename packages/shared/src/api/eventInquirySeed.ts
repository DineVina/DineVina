// Demo data for the F6 mock adapter only. Mirrors the Figma "UI-UX DineVina" B7/B8/B9 frames.
import type { EventHistoryEntry, EventInquiry, EventInquiryStatus, EventProposal } from '../types/eventInquiry'

const at = (day: string, time: string) => new Date(`${day}T${time}:00+07:00`).toISOString()

function step(
  id: string, created: string, actor: EventHistoryEntry['actor_role'], name: string,
  from: EventInquiryStatus | undefined, to: EventInquiryStatus, body: string,
): EventHistoryEntry {
  return { id, kind: 'status', actor_role: actor, actor_name: name, from_status: from, to_status: to, body, created_at: created }
}

function message(id: string, created: string, actor: EventHistoryEntry['actor_role'], name: string, body: string): EventHistoryEntry {
  return { id, kind: 'message', actor_role: actor, actor_name: name, body, created_at: created }
}

const base = {
  venue_id: 'v-hcmc-001',
  venue_name: 'Nhà Hàng Việt Xưa Sài Gòn',
  contact_preference: 'email' as const,
  preferred_time: '18:00',
}

const proposalV2: EventProposal = {
  version: 2,
  status: 'accepted',
  menu_summary: 'Set họp lớp 7 món + nước ngọt',
  area: 'Phòng Sen · tối đa 36 khách',
  pricing_mode: 'per_guest',
  price_vnd: 350_000,
  total_vnd: 8_750_000,
  terms: 'Cọc 30% trong 48h · hủy trước 5 ngày hoàn cọc',
  valid_until: '2026-12-25',
  event_date: '2027-01-03',
  start_time: '18:30',
  end_time: '21:30',
  seats_reserved: 25,
  created_at: at('2026-12-18', '16:00'),
  responded_at: at('2026-12-19', '10:40'),
}

export function partnerSeed(): EventInquiry[] {
  return [
    {
      ...base,
      id: 'evt-1032', inquiry_code: 'EV-1032', customer_id: 'cust-ha-pham', customer_name: 'Phạm Thu Hà',
      customer_phone: '097 123 4108', customer_email: 'ha.pham@email.vn', occasion: 'Sinh nhật',
      preferred_date: '2026-12-27', party_size: 30, budget_min_vnd: 8_000_000, budget_max_vnd: 10_000_000,
      special_needs: 'Cần góc sân khấu nhỏ để phát biểu, khách tự mang bánh kem, có 3 khách ăn chay.',
      status: 'submitted', proposals: [],
      history: [step('h-1032-1', at('2026-12-18', '20:14'), 'customer', 'Khách hàng', undefined, 'submitted', 'Gửi yêu cầu tiệc')],
      created_at: at('2026-12-18', '20:14'), updated_at: at('2026-12-18', '20:14'),
    },
    {
      ...base,
      id: 'evt-1035', inquiry_code: 'EV-1035', customer_id: 'cust-quang', customer_name: 'Lê Minh Quang',
      customer_phone: '090 888 2211', customer_email: 'quang.le@congty.vn', occasion: 'Tất niên công ty',
      preferred_date: '2027-01-10', party_size: 40, budget_min_vnd: 20_000_000, budget_max_vnd: 25_000_000,
      special_needs: 'Cần máy chiếu và micro.', status: 'clarification_requested', proposals: [],
      history: [
        step('h-1035-1', at('2026-12-17', '09:10'), 'customer', 'Khách hàng', undefined, 'submitted', 'Gửi yêu cầu tiệc'),
        step('h-1035-2', at('2026-12-17', '11:00'), 'partner_staff', 'Trần Thị Lan', 'submitted', 'under_review', 'Mở xem xét'),
        step('h-1035-3', at('2026-12-17', '11:05'), 'partner_staff', 'Trần Thị Lan', 'under_review', 'clarification_requested',
          'Anh/chị muốn dùng set menu hay gọi món? Giờ kết thúc dự kiến?'),
      ],
      created_at: at('2026-12-17', '09:10'), updated_at: at('2026-12-17', '11:05'),
    },
    {
      ...base,
      id: 'evt-1029', inquiry_code: 'EV-1029', customer_id: 'cust-an', customer_name: 'Nguyễn Hoài An',
      customer_phone: '093 456 7788', customer_email: 'an.nguyen@email.vn', occasion: 'Họp lớp 20 năm',
      preferred_date: '2027-01-03', preferred_time: '18:30', party_size: 25, budget_min_vnd: 10_000_000, budget_max_vnd: 12_000_000,
      special_needs: 'Muốn chụp ảnh tập thể.', status: 'proposal_accepted',
      proposals: [
        { ...proposalV2, version: 1, status: 'revision_requested', price_vnd: 380_000, total_vnd: 9_500_000,
          created_at: at('2026-12-17', '15:00'), customer_note: 'Có thể giảm còn 350k/khách không?' },
        proposalV2,
      ],
      history: [
        step('h-1029-1', at('2026-12-16', '19:00'), 'customer', 'Khách hàng', undefined, 'submitted', 'Gửi yêu cầu tiệc'),
        step('h-1029-2', at('2026-12-17', '15:00'), 'partner_staff', 'Trần Thị Lan', 'under_review', 'proposal_sent', 'Gửi đề xuất v1'),
        step('h-1029-3', at('2026-12-18', '09:00'), 'customer', 'Khách hàng', 'proposal_sent', 'revision_requested', 'Có thể giảm còn 350k/khách không?'),
        step('h-1029-4', at('2026-12-18', '16:00'), 'partner_staff', 'Trần Thị Lan', 'under_review', 'proposal_sent', 'Gửi đề xuất v2'),
        step('h-1029-5', at('2026-12-19', '10:40'), 'customer', 'Khách hàng', 'proposal_sent', 'proposal_accepted', 'Chấp nhận đề xuất v2'),
      ],
      created_at: at('2026-12-16', '19:00'), updated_at: at('2026-12-19', '10:40'),
    },
    {
      ...base,
      id: 'evt-1021', inquiry_code: 'EV-1021', customer_id: 'cust-binh', customer_name: 'Đỗ Thanh Bình',
      customer_phone: '091 222 3344', customer_email: 'binh.do@email.vn', occasion: 'Kỷ niệm công ty',
      preferred_date: '2026-12-20', party_size: 80, budget_min_vnd: 25_000_000, budget_max_vnd: 30_000_000,
      special_needs: '', status: 'closed_unavailable', proposals: [],
      history: [
        step('h-1021-1', at('2026-12-10', '08:00'), 'customer', 'Khách hàng', undefined, 'submitted', 'Gửi yêu cầu tiệc'),
        step('h-1021-2', at('2026-12-10', '10:00'), 'partner_staff', 'Trần Thị Lan', 'under_review', 'closed_unavailable',
          'Vượt sức chứa: nhà hàng chỉ nhận tối đa 60 khách.'),
      ],
      created_at: at('2026-12-10', '08:00'), updated_at: at('2026-12-10', '10:00'),
    },
  ]
}

/** One sample inquiry with a pending proposal so a new customer can try accept / revise / decline. */
export function customerSeed(customer: { id: string; name: string }): EventInquiry {
  return {
    id: `evt-demo-${customer.id}`, inquiry_code: 'EV-1040', venue_id: 'v-hcmc-002', venue_name: 'Hoàng Gia Lẩu & Nướng Than Hoa',
    customer_id: customer.id, customer_name: customer.name, customer_phone: '', customer_email: '',
    contact_preference: 'email', occasion: 'Sinh nhật', preferred_date: '2027-01-10', preferred_time: '18:00',
    party_size: 24, budget_min_vnd: 10_000_000, budget_max_vnd: 20_000_000, special_needs: 'Cần không gian riêng cho 24 khách.',
    status: 'proposal_sent',
    proposals: [{
      version: 1, status: 'sent', menu_summary: 'Menu lẩu nướng 8 món + phòng VIP', area: 'Phòng VIP · tối đa 30 khách',
      pricing_mode: 'package', price_vnd: 14_800_000, total_vnd: 14_800_000,
      terms: 'Cọc 30% trong 24 giờ sau khi chấp nhận. Hủy trước 3 ngày hoàn 100% cọc.',
      valid_until: '2027-01-05', event_date: '2027-01-10', start_time: '18:00', end_time: '21:00', seats_reserved: 30,
      created_at: at('2026-12-19', '14:00'),
    }],
    history: [
      step(`h-${customer.id}-1`, at('2026-12-18', '20:00'), 'customer', customer.name, undefined, 'submitted', 'Gửi yêu cầu tiệc'),
      message(`h-${customer.id}-2`, at('2026-12-18', '20:00'), 'customer', customer.name, 'Cần không gian riêng cho 24 khách.'),
      step(`h-${customer.id}-3`, at('2026-12-19', '14:00'), 'partner_staff', 'Nhà hàng', 'under_review', 'proposal_sent',
        'Đã gửi gói 14,8 triệu gồm menu và phòng VIP.'),
    ],
    created_at: at('2026-12-18', '20:00'), updated_at: at('2026-12-19', '14:00'),
  }
}

/** Mock seats per venue area used for the confirmation capacity check. */
export const MOCK_VENUE_CAPACITY: Record<string, number> = { 'v-hcmc-001': 36, 'v-hcmc-002': 60 }
