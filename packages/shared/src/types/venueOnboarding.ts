export type VenueOnboardingStatus =
  | 'draft'
  | 'pending'
  | 'returned'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'superseded'

export type VenueRevision = {
  id: string
  venue_id: string
  revision_number: number
  name: string
  tagline: string
  description: string
  address: string
  district: string
  city: string
  cuisine: string
  price_range: string
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  cover_image: string
  gallery_images: string[]
  amenities: string[]
  opening_hours: string
  contact_phone: string
  cancellation_policy: string
  status: string
  submitted_by: string | null
  submitted_at: string | null
  submitted_at_vn: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  reviewed_at_vn: string | null
  decision_reason: string
  missing_required_fields: string[]
  created_by: string
  created_at: string
  updated_at: string
}

export type VenueModerationAudit = {
  id: string
  revision_id: string
  revision_number: number
  action: string
  from_status: string | null
  to_status: string
  actor_id: string
  actor_role: string
  reason: string
  created_at: string
  created_at_vn: string
}

export type StaffVenueItem = {
  id: string
  slug: string
  owner_user_id: string
  published_status: string
  lifecycle_status: VenueOnboardingStatus
  is_public: boolean
  has_published_version: boolean
  published_revision: VenueRevision | null
  latest_revision: VenueRevision
  revisions: VenueRevision[]
  audits: VenueModerationAudit[]
  created_by: string
  created_at: string
  updated_at: string
  updated_by: string
  is_sample: boolean
  sample_label: string
}

export type VenueWritePayload = {
  name: string
  tagline?: string
  description: string
  address: string
  district: string
  city?: string
  cuisine: string
  price_range?: string
  min_budget_vnd: number
  max_budget_vnd: number
  max_capacity: number
  cover_image: string
  gallery_images?: string[]
  amenities?: string[]
  opening_hours: string
  contact_phone: string
  cancellation_policy?: string
  expected_revision?: number
}

export type PartnerVenueListResponse = {
  total: number
  items: StaffVenueItem[]
}

export type AdminVenueListResponse = {
  total: number
  page: number
  page_size: number
  pending_count: number
  returned_count: number
  approved_count: number
  draft_count: number
  items: StaffVenueItem[]
}

export const VENUE_REQUIRED_FIELD_LABELS: Record<string, string> = {
  name: 'Tên nhà hàng',
  description: 'Mô tả',
  address: 'Địa chỉ',
  district: 'Quận / khu vực',
  cuisine: 'Loại ẩm thực',
  price_range: 'Khoảng giá (min/max VNĐ > 0)',
  max_capacity: 'Sức chứa (> 0)',
  opening_hours: 'Giờ mở cửa',
  contact_phone: 'Số điện thoại',
  cover_image: 'Ảnh bìa',
}

export const HCMC_DISTRICT_OPTIONS = [
  'Quận 1',
  'Quận 3',
  'Quận 5',
  'Quận 7',
  'Quận 10',
  'Bình Thạnh',
  'Phú Nhuận',
  'Tân Bình',
  'Gò Vấp',
  'Thủ Đức',
]

export const CUISINE_OPTIONS = [
  'Món Việt',
  'Món Nhật',
  'Lẩu',
  'Nướng',
  'Hải sản',
  'Món chay',
  'Âu - Á',
  'Dimsum & Trung Hoa',
]

export function getVenueStatusMeta(status: string): { label: string; tone: string } {
  switch (status) {
    case 'draft':
      return { label: 'Bản nháp', tone: 'neutral' }
    case 'pending':
      return { label: 'Chờ duyệt', tone: 'pending' }
    case 'returned':
      return { label: 'Cần sửa', tone: 'cancelled' }
    case 'approved':
      return { label: 'Đã duyệt', tone: 'confirmed' }
    case 'rejected':
      return { label: 'Từ chối', tone: 'cancelled' }
    case 'suspended':
      return { label: 'Tạm ngưng', tone: 'cancelled' }
    case 'superseded':
      return { label: 'Đã thay thế', tone: 'neutral' }
    default:
      return { label: status, tone: 'neutral' }
  }
}

export function getVenueAuditActionLabel(action: string): string {
  switch (action) {
    case 'created_draft':
      return 'Tạo bản nháp'
    case 'edited_draft':
      return 'Cập nhật bản nháp'
    case 'submitted':
      return 'Gửi duyệt'
    case 'approved':
      return 'Admin duyệt công khai'
    case 'returned':
      return 'Admin trả sửa'
    case 'rejected':
      return 'Admin từ chối'
    case 'suspended':
      return 'Admin tạm ngưng'
    default:
      return action
  }
}
