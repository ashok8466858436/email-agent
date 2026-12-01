import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import type { SortOrder } from '../../types'

export interface Column<T, K extends string = string> {
  key: string
  header: string
  render: (row: T) => ReactNode
  sortKey?: K
  width?: string
  align?: 'left' | 'right' | 'center'
  filter?: ReactNode
}

interface Props<T, K extends string> {
  columns: Column<T, K>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  sortBy?: K
  order?: SortOrder
  onSort?: (key: K) => void
  onRowClick?: (row: T) => void
  empty?: ReactNode
  skeletonRows?: number
  showFilters?: boolean
}

export function DataTable<T, K extends string>({ columns, rows, rowKey, loading, sortBy, order, onSort, onRowClick, empty, skeletonRows = 6, showFilters = false }: Props<T, K>) {
  const showSkeleton = loading && rows.length === 0
  return (
    <div className={`table-wrap${loading && rows.length > 0 ? ' is-refreshing' : ''}`}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => {
              const active = col.sortKey !== undefined && col.sortKey === sortBy
              return (
                <th key={col.key} style={{ width: col.width, textAlign: col.align }} aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {col.sortKey && onSort ? (
                    <button type="button" className={`th-sort${active ? ' is-active' : ''}`} onClick={() => onSort(col.sortKey as K)}>
                      {col.header}
                      <span className="sort-indicator">
                        {active ? order === 'asc' ? <ArrowUp size={14} strokeWidth={2.4} /> : <ArrowDown size={14} strokeWidth={2.4} /> : <ChevronsUpDown size={14} />}
                      </span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              )
            })}
          </tr>
          {showFilters && (
            <tr className="filter-row">
              {columns.map((col) => (
                <th key={col.key} style={{ width: col.width }}>
                  {col.filter ?? <span className="filter-placeholder" aria-hidden />}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {showSkeleton &&
            Array.from({ length: skeletonRows }, (_, i) => (
              <tr key={`sk-${i}`} className="skeleton-row">
                {columns.map((col) => (
                  <td key={col.key}>
                    <span className="skeleton" />
                  </td>
                ))}
              </tr>
            ))}
          {!showSkeleton &&
            rows.map((row) => (
              <tr
                key={rowKey(row)}
                className={onRowClick ? 'is-clickable' : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key} style={{ textAlign: col.align }}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
      {!loading && rows.length === 0 && empty}
    </div>
  )
}
