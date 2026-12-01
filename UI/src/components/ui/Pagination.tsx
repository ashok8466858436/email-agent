import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { Select } from './Field'

interface Props {
  page: number
  pageSize: number
  total: number
  totalPages: number
  pageSizeOptions?: number[]
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}

function pageItems(current: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1)
  const pages = new Set([1, totalPages, current - 1, current, current + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b)
  const items: (number | 'gap')[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) items.push('gap')
    items.push(p)
  })
  return items
}

export function Pagination({ page, pageSize, total, totalPages, pageSizeOptions = [5, 10, 20, 50], onPageChange, onPageSizeChange }: Props) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const last = Math.max(totalPages, 1)

  return (
    <div className="pagination">
      <div className="pagination-info">
        Showing <strong>{from}</strong>–<strong>{to}</strong> of <strong>{total}</strong>
        <span className="pagination-size">
          Rows
          <Select
            value={String(pageSize)}
            options={pageSizeOptions.map((size) => ({ value: String(size), label: String(size) }))}
            onChange={(v) => onPageSizeChange(Number(v))}
            aria-label="Rows per page"
          />
        </span>
      </div>
      <nav className="pagination-pages" aria-label="Pagination">
        <button type="button" className="page-btn" disabled={page <= 1} onClick={() => onPageChange(1)} aria-label="First page">
          <ChevronsLeft size={16} />
        </button>
        <button type="button" className="page-btn" disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>
        {pageItems(page, last).map((item, i) =>
          item === 'gap' ? (
            <span key={`gap-${i}`} className="page-gap">…</span>
          ) : (
            <button
              type="button"
              key={item}
              className={`page-btn${item === page ? ' is-current' : ''}`}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ),
        )}
        <button type="button" className="page-btn" disabled={page >= last} onClick={() => onPageChange(page + 1)} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
        <button type="button" className="page-btn" disabled={page >= last} onClick={() => onPageChange(last)} aria-label="Last page">
          <ChevronsRight size={16} />
        </button>
      </nav>
    </div>
  )
}
