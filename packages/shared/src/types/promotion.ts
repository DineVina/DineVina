export type PromotionKind = 'promotion' | 'editorial_content'
export type PromotionDiscountType = 'percent' | 'amount_vnd' | 'none'
export type PromotionLifecycleStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'withdrawn'
  | 'suspended'

export type PublicPromotion = {
  id: string
  venue_id: string
  venue_name: string
  venue_slug: string
  venue_district: string
  venue_cuisine: string
  venue_cover_image: string
  revision_id: string
  revision_number: number
  kind: PromotionKind
  title: string
  description: string
  discount_type: PromotionDiscountType
  discount_value: number
  discount_label: string
  conditions: string
  image_url: string
  starts_at: string
  ends_at: string
  starts_at_vn: string
  ends_at_vn: string
  is_sample: boolean
  sample_label: string
}

export type PromotionRevision = {
  id: string
  promotion_id: string
  revision_number: number
  kind: PromotionKind
  title: string
  description: string
  discount_type: PromotionDiscountType
  discount_value: number
  discount_label: string
  conditions: string
  image_url: string
  starts_at: string
  ends_at: string
  starts_at_vn: string
  ends_at_vn: string
  status: string
  validity_state: 'upcoming' | 'active' | 'expired'
  submitted_by: string | null
  submitted_at: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  decision_reason: string
  created_by: string
  created_at: string
  updated_at: string
}

export type PromotionAudit = {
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
}

export type StaffPromotion = {
  id: string
  venue_id: string
  venue_name: string
  venue_status: string
  kind: PromotionKind
  lifecycle_status: PromotionLifecycleStatus
  has_published_version: boolean
  is_public_active: boolean
  published_revision: PromotionRevision | null
  latest_revision: PromotionRevision
  revisions: PromotionRevision[]
  audits: PromotionAudit[]
  created_by: string
  created_at: string
  updated_at: string
  updated_by: string
  is_sample: boolean
  sample_label: string
}

export type PromotionWritePayload = {
  kind: PromotionKind
  title: string
  description: string
  discount_type: PromotionDiscountType
  discount_value: number
  conditions: string
  image_url: string
  starts_at: string
  ends_at: string
  expected_revision?: number
}

export type PublicPromotionListResponse = {
  total: number
  page: number
  page_size: number
  items: PublicPromotion[]
}

export type PartnerPromotionListResponse = {
  venue_id: string
  venue_name: string
  venue_status: string
  total: number
  items: StaffPromotion[]
}

export type AdminPromotionListResponse = {
  total: number
  page: number
  page_size: number
  pending_count: number
  items: StaffPromotion[]
}

export function getPromotionStatusMeta(status: string): { label: string; tone: string } {
  switch (status) {
    case 'draft':
      return { label: 'Bản nháp', tone: 'neutral' }
    case 'pending':
      return { label: 'Chờ duyệt', tone: 'pending' }
    case 'approved':
      return { label: 'Đã duyệt', tone: 'confirmed' }
    case 'rejected':
      return { label: 'Bị từ chối', tone: 'cancelled' }
    case 'withdrawn':
      return { label: 'Đã rút', tone: 'neutral' }
    case 'suspended':
      return { label: 'Tạm ngưng', tone: 'cancelled' }
    case 'superseded':
      return { label: 'Đã thay thế', tone: 'neutral' }
    default:
      return { label: status, tone: 'neutral' }
  }
}

export function getPromotionAuditActionLabel(action: string): string {
  switch (action) {
    case 'created_draft':
      return 'Tạo bản nháp'
    case 'edited_draft':
      return 'Cập nhật bản nháp'
    case 'submitted':
      return 'Gửi duyệt'
    case 'approved':
      return 'Quản trị viên duyệt'
    case 'rejected':
      return 'Quản trị viên từ chối'
    case 'suspended':
      return 'Quản trị viên tạm ngưng'
    case 'withdrawn':
      return 'Rút ưu đãi'
    default:
      return action
  }
}
