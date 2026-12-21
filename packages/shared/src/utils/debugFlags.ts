/**
 * Bảng kiểm tra phân quyền (probe 401/403) và ID nội bộ chỉ dành cho dev/demo.
 * Bật khi chạy dev server, hoặc thêm `?debug=rbac` vào URL trên bản build.
 */
export function isRbacDebugEnabled(isDev: boolean, search?: string): boolean {
  if (isDev) return true
  const query = search ?? (typeof window === 'undefined' ? '' : window.location.search)
  return new URLSearchParams(query).get('debug') === 'rbac'
}
