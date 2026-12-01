import { useEffect, useMemo, useState } from 'react'
import { FilterX, Inbox, Plus, RefreshCw, SearchX, SlidersHorizontal } from 'lucide-react'
import { api } from '../api'
import { NewEmailForm } from '../components/NewEmailForm'
import {
  Avatar,
  Button,
  Card,
  ColumnFilterInput,
  DataTable,
  EmptyState,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  TypeBadge,
} from '../components/ui'
import type { Column, SelectOption } from '../components/ui'
import { formatDate, formatRelative } from '../format'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useStats } from '../hooks/statsContext'
import { useTicker } from '../hooks/useTicker'
import type { EmailPage, EmailStatus, EmailSummary, EmailType, SortField, SortOrder } from '../types'


const STATUS_OPTIONS: SelectOption<EmailStatus | ''>[] = [
  { value: '', label: 'All statuses' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'PENDING_APPROVAL', label: 'Pending approval' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'REPLIED', label: 'Replied' },
  { value: 'IGNORED', label: 'Ignored' },
]

const TYPE_OPTIONS: SelectOption<EmailType | ''>[] = [
  { value: '', label: 'All types' },
  { value: 'COMPLAINT', label: 'Complaint' },
  { value: 'PROMOTIONAL', label: 'Promotional' },
  { value: 'WISH', label: 'Wish' },
  { value: 'OTHER', label: 'Other' },
]

interface ColumnFilters {
  sender: string
  subject: string
  threadId: string
}

const EMPTY_COLUMN_FILTERS: ColumnFilters = { sender: '', subject: '', threadId: '' }


interface Props {
  initialStatus?: EmailStatus
  onOpen: (threadId: string) => void
}

export function EmailConsolePage({ initialStatus, onOpen }: Props) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [searchText, setSearchText] = useState('')
  const [status, setStatus] = useState<EmailStatus | ''>(initialStatus ?? '')
  const [emailType, setEmailType] = useState<EmailType | ''>('')
  const [sortBy, setSortBy] = useState<SortField>('updated_at')
  const [order, setOrder] = useState<SortOrder>('desc')
  const [composeOpen, setComposeOpen] = useState(false)
  const [showColumnFilters, setShowColumnFilters] = useState(false)
  const [columnFilters, setColumnFilters] = useState<ColumnFilters>(EMPTY_COLUMN_FILTERS)

  const search = useDebouncedValue(searchText.trim(), 350)
  const { sender, subject, threadId } = useDebouncedValue(columnFilters, 350)

  const setColumnFilter = (key: keyof ColumnFilters) => (value: string) => setColumnFilters((prev) => ({ ...prev, [key]: value }))

  const filterKey = JSON.stringify([search, status, emailType, sender, subject, threadId, pageSize])
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    // Any filter change returns the user to the first page (adjusting state during render).
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  const queryKey = JSON.stringify([page, pageSize, search, status, emailType, sender, subject, threadId, sortBy, order])
  const [result, setResult] = useState<EmailPage | null>(null)
  const [resultKey, setResultKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { tick, refresh: refreshList } = useTicker()
  const { stats, reload: reloadStats } = useStats()
  const refresh = () => {
    refreshList()
    reloadStats()
  }
  const [loadedTick, setLoadedTick] = useState(-1)
  const loading = resultKey !== queryKey || loadedTick !== tick

  useEffect(() => {
    let cancelled = false
    api
      .searchEmails({ page, pageSize, search, status, emailType, sender, subject, threadId, sortBy, order })
      .then((data) => {
        if (cancelled) return
        setResult(data)
        setError(null)
        if (data.total_pages > 0 && page > data.total_pages) setPage(data.total_pages)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (cancelled) return
        setResultKey(queryKey)
        setLoadedTick(tick)
      })
    return () => {
      cancelled = true
    }
  }, [page, pageSize, search, status, emailType, sender, subject, threadId, sortBy, order, tick, queryKey])

  const handleSort = (key: SortField) => {
    if (key === sortBy) setOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    else {
      setSortBy(key)
      setOrder(key === 'created_at' || key === 'updated_at' ? 'desc' : 'asc')
    }
  }

  const columnFilterCount = [columnFilters.sender, columnFilters.subject, columnFilters.threadId, status, emailType].filter(Boolean).length
  const filtersActive = Boolean(searchText || columnFilterCount)
  const resetFilters = () => {
    setSearchText('')
    setStatus('')
    setEmailType('')
    setColumnFilters(EMPTY_COLUMN_FILTERS)
  }

  const columns = useMemo<Column<EmailSummary, SortField>[]>(
    () => [
      {
        key: 'sender',
        header: 'Sender',
        sortKey: 'sender',
        width: '24%',
        filter: <ColumnFilterInput label="sender" value={columnFilters.sender} onChange={setColumnFilter('sender')} placeholder="Sender email…" />,
        render: (row) => (
          <div className="cell-person">
            <Avatar email={row.sender} size={34} />
            <span className="cell-ellipsis">{row.sender}</span>
          </div>
        ),
      },
      {
        key: 'subject',
        header: 'Subject',
        sortKey: 'subject',
        filter: (
          <div className="col-filter-pair">
            <ColumnFilterInput label="subject" value={columnFilters.subject} onChange={setColumnFilter('subject')} placeholder="Subject…" />
            <ColumnFilterInput label="thread ID" value={columnFilters.threadId} onChange={setColumnFilter('threadId')} placeholder="Thread ID…" />
          </div>
        ),
        render: (row) => (
          <div className="cell-stack">
            <span className="cell-title cell-ellipsis">{row.subject}</span>
            <code className="cell-sub">{row.thread_id}</code>
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        sortKey: 'email_type',
        width: '140px',
        filter: <Select className="col-filter-select" value={emailType} options={TYPE_OPTIONS} onChange={setEmailType} aria-label="Filter by type" />,
        render: (row) => <TypeBadge type={row.email_type} />,
      },
      {
        key: 'status',
        header: 'Status',
        sortKey: 'status',
        width: '180px',
        filter: <Select className="col-filter-select" value={status} options={STATUS_OPTIONS} onChange={setStatus} aria-label="Filter by status" />,
        render: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: 'updated',
        header: 'Updated',
        sortKey: 'updated_at',
        width: '150px',
        align: 'right',
        render: (row) => (
          <span className="cell-time" title={formatDate(row.updated_at)}>
            {formatRelative(row.updated_at)}
          </span>
        ),
      },
    ],
    [columnFilters, emailType, status],
  )

  const rows = result?.items ?? []

  return (
    <div className="page">
      <PageHeader
        eyebrow="Email console"
        title="Email threads"
        description="Every email processed by the LangGraph agent, with its classification, approval state and checkpoint history."
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={16} />} onClick={refresh} loading={loading && rows.length > 0}>
              Refresh
            </Button>
            <Button icon={<Plus size={16} strokeWidth={2.4} />} onClick={() => setComposeOpen(true)}>
              New email
            </Button>
          </>
        }
      />

      <div className="status-pills" role="tablist" aria-label="Quick status filter">
        {STATUS_OPTIONS.map((opt) => {
          const value = opt.value
          const n = stats ? (value ? stats.byStatus[value] : stats.total) : null
          return (
            <button
              key={value || 'all'}
              type="button"
              role="tab"
              aria-selected={status === value}
              className={`status-pill${status === value ? ' is-active' : ''}${value ? ` pill-${value.toLowerCase()}` : ''}`}
              onClick={() => setStatus(value)}
            >
              <span className="status-pill-dot" />
              {opt.label}
              <span className="status-pill-count">{n ?? '·'}</span>
            </button>
          )
        })}
      </div>

      <Card padded={false} className="list-card">
        <div className="toolbar">
          <div className="toolbar-search">
            <SearchInput value={searchText} onChange={setSearchText} placeholder="Search sender, subject or thread ID…" />
          </div>
          <div className="toolbar-filters">
            <button
              type="button"
              className={`filter-toggle${showColumnFilters ? ' is-active' : ''}`}
              aria-pressed={showColumnFilters}
              onClick={() => setShowColumnFilters((v) => !v)}
            >
              <SlidersHorizontal size={16} />
              <span>{showColumnFilters ? 'Hide filters' : 'Column filters'}</span>
              {columnFilterCount > 0 && <span className="filter-toggle-badge">{columnFilterCount}</span>}
            </button>
            {filtersActive && (
              <Button variant="ghost" size="sm" icon={<FilterX size={15} />} onClick={resetFilters}>
                Clear all
              </Button>
            )}
          </div>
        </div>

        {error && <p className="error toolbar-error">Failed to load emails: {error}</p>}

        <DataTable
          columns={columns}
          showFilters={showColumnFilters}
          rows={rows}
          rowKey={(row) => row.thread_id}
          loading={loading}
          sortBy={sortBy}
          order={order}
          onSort={handleSort}
          onRowClick={(row) => onOpen(row.thread_id)}
          skeletonRows={pageSize > 10 ? 10 : pageSize}
          empty={
            <EmptyState
              icon={filtersActive ? <SearchX size={26} strokeWidth={1.8} /> : <Inbox size={26} strokeWidth={1.8} />}
              title={filtersActive ? 'No matching threads' : 'No emails yet'}
              description={filtersActive ? 'Try a different search or clear the filters.' : 'Send a sample email to watch the agent process it.'}
              action={
                filtersActive ? (
                  <Button variant="secondary" onClick={resetFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button onClick={() => setComposeOpen(true)}>New email</Button>
                )
              }
            />
          }
        />

        {result && result.total > 0 && (
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={result.total}
            totalPages={result.total_pages}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </Card>

      <Modal open={composeOpen} title="Send a new email" onClose={() => setComposeOpen(false)}>
        <NewEmailForm
          onCancel={() => setComposeOpen(false)}
          onCreated={(threadId) => {
            setComposeOpen(false)
            refresh()
            onOpen(threadId)
          }}
        />
      </Modal>
    </div>
  )
}
