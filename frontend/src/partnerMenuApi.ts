import type { DishItem, MenuCategory } from './venueTypes'

export type PartnerDish = DishItem & {
  venue_id: string
  image_url: string
  dietary_tags: string[]
  is_signature: boolean
  revision: number
  deleted_at: string | null
  created_at: string | null
  updated_at: string | null
  updated_by: string
}

export type PartnerMenuCategory = {
  category_name: string
  dishes: PartnerDish[]
}

export type PartnerMenuResponse = {
  venue_id: string
  venue_name: string
  venue_status: string
  available_categories: string[]
  dishes: PartnerDish[]
  menu_categories: PartnerMenuCategory[]
}

export type DishWritePayload = {
  category_name: string
  name: string
  description: string
  price_vnd: number
  image_url: string
  dietary_tags: string[]
  is_signature: boolean
  is_available: boolean
  expected_revision?: number
}

export class PartnerMenuApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'PartnerMenuApiError'
    this.status = status
    this.code = code
  }
}

export const PARTNER_DEMO_VENUES: Array<{ id: string; name: string }> = [
  { id: 'v-hcmc-001', name: 'Nhà Hàng Việt Xưa Sài Gòn' },
  { id: 'v-hcmc-002', name: 'Hoàng Gia Lẩu & Nướng Than Hoa' },
]

function partnerHeaders(userName: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-User-Id': userName.trim() || 'partner-demo',
    'X-User-Role': 'partner_staff',
    'X-Partner-Venues': PARTNER_DEMO_VENUES.map((v) => v.id).join(','),
  }
}

async function parseError(response: Response): Promise<PartnerMenuApiError> {
  try {
    const body = (await response.json()) as {
      detail?: { code?: string; message?: string } | Array<{ msg?: string }>
    }
    if (Array.isArray(body?.detail)) {
      const msg = body.detail.map((item) => item.msg).filter(Boolean).join('; ')
      return new PartnerMenuApiError(
        response.status,
        'VALIDATION_ERROR',
        msg || `Dữ liệu không hợp lệ (HTTP ${response.status})`,
      )
    }
    const code = body?.detail?.code || `HTTP_${response.status}`
    const message = body?.detail?.message || `Yêu cầu thất bại (${code})`
    return new PartnerMenuApiError(response.status, code, message)
  } catch {
    return new PartnerMenuApiError(
      response.status,
      `HTTP_${response.status}`,
      `Lỗi kết nối máy chủ (HTTP ${response.status})`,
    )
  }
}

export async function fetchPartnerMenu(
  venueId: string,
  userName: string,
  signal?: AbortSignal,
): Promise<PartnerMenuResponse> {
  const response = await fetch(`/api/partner/venues/${encodeURIComponent(venueId)}/dishes`, {
    headers: partnerHeaders(userName),
    signal,
  })
  if (!response.ok) throw await parseError(response)
  return (await response.json()) as PartnerMenuResponse
}

export async function createPartnerDish(
  venueId: string,
  userName: string,
  payload: DishWritePayload,
): Promise<PartnerDish> {
  const response = await fetch(`/api/partner/venues/${encodeURIComponent(venueId)}/dishes`, {
    method: 'POST',
    headers: partnerHeaders(userName),
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw await parseError(response)
  return (await response.json()) as PartnerDish
}

export async function updatePartnerDish(
  venueId: string,
  dishId: string,
  userName: string,
  payload: DishWritePayload,
): Promise<PartnerDish> {
  const response = await fetch(
    `/api/partner/venues/${encodeURIComponent(venueId)}/dishes/${encodeURIComponent(dishId)}`,
    {
      method: 'PUT',
      headers: partnerHeaders(userName),
      body: JSON.stringify(payload),
    },
  )
  if (!response.ok) throw await parseError(response)
  return (await response.json()) as PartnerDish
}

export async function deletePartnerDish(
  venueId: string,
  dishId: string,
  userName: string,
  expectedRevision?: number,
): Promise<PartnerDish> {
  const query = expectedRevision ? `?expected_revision=${expectedRevision}` : ''
  const response = await fetch(
    `/api/partner/venues/${encodeURIComponent(venueId)}/dishes/${encodeURIComponent(dishId)}${query}`,
    {
      method: 'DELETE',
      headers: partnerHeaders(userName),
    },
  )
  if (!response.ok) throw await parseError(response)
  return (await response.json()) as PartnerDish
}

export function groupDishesByCategory(dishes: DishItem[]): MenuCategory[] {
  const map = new Map<string, DishItem[]>()
  for (const dish of dishes) {
    const key = dish.category_name || 'Món chính'
    const bucket = map.get(key)
    if (bucket) bucket.push(dish)
    else map.set(key, [dish])
  }
  return Array.from(map.entries()).map(([category_name, items]) => ({
    category_name,
    dishes: items,
  }))
}
