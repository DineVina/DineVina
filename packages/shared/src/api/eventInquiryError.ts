export type EventInquiryErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'INVALID_TRANSITION'
  | 'PROPOSAL_EXPIRED'
  | 'STALE_VERSION'
  | 'CAPACITY_CONFLICT'
  | 'STORAGE_ERROR'
  | 'NETWORK_ERROR'

export type EventInquiryErrorDetail = {
  code?: EventInquiryErrorCode
  message?: string
  field?: string
  available_seats?: number
  conflict_slot?: string
}

export class EventInquiryApiError extends Error {
  constructor(readonly status: number, readonly detail: EventInquiryErrorDetail = {}) {
    super(detail.message || 'Event inquiry request failed')
  }
}

/** Vietnamese message for UI banners; keeps the user's input intact (spec scenario 6). */
export function eventInquiryErrorMessage(error: unknown, fallback = 'Không lưu được thay đổi. Dữ liệu bạn nhập vẫn được giữ, hãy thử lại.') {
  if (!(error instanceof EventInquiryApiError)) return fallback
  switch (error.detail.code) {
    case 'VALIDATION_ERROR':
      return error.detail.message || 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.'
    case 'NOT_FOUND':
    case 'FORBIDDEN':
      return 'Bạn không có quyền xem hoặc thao tác yêu cầu tiệc này.'
    case 'INVALID_TRANSITION':
      return 'Yêu cầu đã đổi trạng thái ở nơi khác. Hãy tải lại để xem trạng thái mới nhất.'
    case 'PROPOSAL_EXPIRED':
      return 'Đề xuất này đã hết hiệu lực. Hãy xin nhà hàng gửi đề xuất mới.'
    case 'STALE_VERSION':
      return 'Đã có phiên bản đề xuất mới hơn. Hãy tải lại để xem bản mới nhất.'
    case 'CAPACITY_CONFLICT':
      return error.detail.message || 'Không còn đủ sức chứa cho khung giờ này.'
    case 'NETWORK_ERROR':
      return 'Không kết nối được máy chủ. Dữ liệu bạn nhập vẫn được giữ, hãy thử lại.'
    default:
      return error.detail.message || fallback
  }
}
