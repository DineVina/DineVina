/**
 * Lời báo lỗi hiển thị cho người dùng. `fetch` ném TypeError kèm câu tiếng Anh của trình duyệt
 * ("Failed to fetch") khi mất kết nối, nên trường hợp đó dùng câu tiếng Việt của màn hình đang gọi.
 */
export function requestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return `${/[.!?]$/.test(fallback) ? fallback : `${fallback}.`} Hãy kiểm tra kết nối mạng rồi thử lại.`
  }
  return error instanceof Error && error.message ? error.message : fallback
}
