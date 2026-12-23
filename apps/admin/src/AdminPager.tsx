export default function AdminPager({
  label,
  page,
  pageSize,
  total,
  onPage,
}: {
  label: string
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (total <= pageSize) {
    return <p className="av2-pager-note">Trang {page} · {pageSize} mục/trang</p>
  }
  return (
    <nav className="av2-pager" aria-label={label}>
      <button type="button" className="av2-btn av2-btn-ghost" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
        Trang trước
      </button>
      <span>Trang {page} / {totalPages}</span>
      <button type="button" className="av2-btn av2-btn-ghost" disabled={page >= totalPages} onClick={() => onPage(Math.min(totalPages, page + 1))}>
        Trang sau
      </button>
    </nav>
  )
}
