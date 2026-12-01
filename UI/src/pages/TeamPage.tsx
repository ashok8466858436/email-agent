import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Crown, FilterX, Pencil, RefreshCw, Save, SearchX, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { api, type AppUser, type UpdateAccount, type UserPage, type UserRole, type UserSortKey } from '../api'
import { useAuth } from '../auth/authContext'
import {
  Avatar,
  Banner,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
} from '../components/ui'
import type { Column } from '../components/ui'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useTicker } from '../hooks/useTicker'
import type { SortOrder } from '../types'

type TeamTab = 'USER' | 'ADMIN' | 'SUPER_ADMIN'

const TEAM_TABS: readonly TeamTab[] = ['USER', 'ADMIN', 'SUPER_ADMIN']
const SINGULAR: Record<TeamTab, string> = { USER: 'user', ADMIN: 'admin', SUPER_ADMIN: 'super admin' }
const TAB_LABELS: Record<TeamTab, string> = { USER: 'Users', ADMIN: 'Admins', SUPER_ADMIN: 'Super Admins' }
const ROLE_HINTS: Record<TeamTab, string> = {
  USER: 'Submits emails, tracks status',
  ADMIN: 'Approves replies, manages users',
  SUPER_ADMIN: 'Full access, manages admins',
}
const FETCHERS = { USER: api.searchUsers, ADMIN: api.searchAdmins, SUPER_ADMIN: api.searchSuperAdmins }
const CREATORS = { USER: api.createUser, ADMIN: api.createAdmin, SUPER_ADMIN: api.createSuperAdmin }

function TabIcon({ tab }: { tab: TeamTab }) {
  if (tab === 'SUPER_ADMIN') return <Crown size={16} />
  return tab === 'ADMIN' ? <ShieldCheck size={16} /> : <Users size={16} />
}
type StatusFilter = 'all' | 'active' | 'disabled'

const ROLE_LABELS: Record<UserRole, string> = { SUPER_ADMIN: 'Super Admin', ADMIN: 'Admin', USER: 'User' }

const STATUS_OPTIONS = [
  { value: 'all' as const, label: 'All statuses' },
  { value: 'active' as const, label: 'Active' },
  { value: 'disabled' as const, label: 'Disabled' },
]

function buildColumns(
  onEdit: (u: AppUser) => void,
  onDelete: (u: AppUser) => void,
  currentUsername: string | undefined,
): Column<AppUser, UserSortKey>[] {
  return [
  {
    key: 'username',
    header: 'Username',
    sortKey: 'username',
    render: (u) => (
      <span className="team-user-cell">
        <Avatar email={u.email} size={30} />
        <strong>{u.username}</strong>
      </span>
    ),
  },
  { key: 'email', header: 'Email', sortKey: 'email', render: (u) => <span className="team-email">{u.email}</span> },
  {
    key: 'role',
    header: 'Role',
    render: (u) => <span className={`role-pill role-${u.role.toLowerCase()}`}>{ROLE_LABELS[u.role] ?? u.role}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    sortKey: 'is_active',
    render: (u) => <span className={`status-badge ${u.is_active ? 'active' : 'disabled'}`}>{u.is_active ? 'Active' : 'Disabled'}</span>,
  },
  { key: 'created', header: 'Created', sortKey: 'created_at', render: (u) => new Date(u.created_at).toLocaleString() },
  {
    key: 'actions',
    header: 'Actions',
    align: 'right',
    render: (u) =>
      u.username === currentUsername || u.role === 'SUPER_ADMIN' ? (
        <span className="team-row-self">—</span>
      ) : (
        <span className="team-row-actions">
          <Button variant="secondary" size="sm" icon={<Pencil size={14} />} onClick={() => onEdit(u)} aria-label={`Edit ${u.username}`}>
            Edit
          </Button>
          <Button variant="danger" size="sm" icon={<Trash2 size={14} />} onClick={() => onDelete(u)} aria-label={`Delete ${u.username}`}>
            Delete
          </Button>
        </span>
      ),
  },
  ]
}

interface ListPanelProps {
  kind: TeamTab
  tick: number
  onCreate: () => void
  onEdit: (u: AppUser) => void
  onDelete: (u: AppUser) => void
}

function UserListPanel({ kind, tick, onCreate, onEdit, onDelete }: ListPanelProps) {
  const { user } = useAuth()
  const columns = useMemo(() => buildColumns(onEdit, onDelete, user?.username), [onEdit, onDelete, user?.username])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [searchText, setSearchText] = useState('')
  const search = useDebouncedValue(searchText, 350)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sortBy, setSortBy] = useState<UserSortKey>('created_at')
  const [order, setOrder] = useState<SortOrder>('desc')
  const [result, setResult] = useState<UserPage | null>(null)
  const [resultKey, setResultKey] = useState('')
  const [loadedTick, setLoadedTick] = useState(-1)
  const [error, setError] = useState<string | null>(null)

  const filterKey = `${search}|${status}|${pageSize}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  const queryKey = `${filterKey}|${sortBy}|${order}|${page}`
  const loading = resultKey !== queryKey || loadedTick !== tick
  const filtersActive = searchText.trim() !== '' || status !== 'all'

  useEffect(() => {
    let cancelled = false
    const params = {
      page,
      pageSize,
      search,
      isActive: status === 'all' ? undefined : status === 'active',
      sortBy,
      order,
    }
    const fetcher = FETCHERS[kind]
    fetcher(params)
      .then((data) => {
        if (cancelled) return
        if (data.total_pages > 0 && page > data.total_pages) {
          setPage(data.total_pages)
          return
        }
        setResult(data)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load')
      })
      .finally(() => {
        if (!cancelled) {
          setResultKey(queryKey)
          setLoadedTick(tick)
        }
      })
    return () => {
      cancelled = true
    }
  }, [kind, page, pageSize, search, status, sortBy, order, tick, queryKey])

  const handleSort = (key: UserSortKey) => {
    if (key === sortBy) {
      setOrder((o) => (o === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setOrder(key === 'created_at' ? 'desc' : 'asc')
    }
    setPage(1)
  }

  const resetFilters = () => {
    setSearchText('')
    setStatus('all')
  }

  const noun = `${SINGULAR[kind]}s`
  const rows = result?.items ?? []

  return (
    <Card padded={false} className="list-card team-list-card">
      <div className="toolbar">
        <div className="toolbar-search">
          <SearchInput value={searchText} onChange={setSearchText} placeholder={`Search ${noun} by name or email…`} />
        </div>
        <div className="toolbar-filters">
          <Select<StatusFilter> value={status} onChange={setStatus} options={STATUS_OPTIONS} className="team-status-select" aria-label="Status filter" />
          {filtersActive && (
            <Button variant="ghost" size="sm" icon={<FilterX size={15} />} onClick={resetFilters}>
              Clear all
            </Button>
          )}
        </div>
      </div>

      {error && <p className="error toolbar-error">Failed to load {noun}: {error}</p>}

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(u) => String(u.id)}
        loading={loading}
        sortBy={sortBy}
        order={order}
        onSort={handleSort}
        skeletonRows={pageSize > 10 ? 10 : pageSize}
        empty={
          <EmptyState
            icon={filtersActive ? <SearchX size={26} strokeWidth={1.8} /> : <Users size={26} strokeWidth={1.8} />}
            title={filtersActive ? `No matching ${noun}` : `No ${noun} yet`}
            description={filtersActive ? 'Try a different search or clear the filters.' : `Create the first ${SINGULAR[kind]} to get started.`}
            action={
              filtersActive ? (
                <Button variant="secondary" onClick={resetFilters}>Clear filters</Button>
              ) : (
                <Button icon={<UserPlus size={16} />} onClick={onCreate}>Create {SINGULAR[kind]}</Button>
              )
            }
          />
        }
      />

      {result && result.total > 0 && (
        <Pagination
          page={result.page}
          pageSize={result.page_size}
          total={result.total}
          totalPages={result.total_pages}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      )}
    </Card>
  )
}

interface CreateModalProps {
  open: boolean
  defaultRole: TeamTab
  canCreateAdmin: boolean
  onClose: () => void
  onCreated: (user: AppUser) => void
}

function CreateAccountModal({ open, defaultRole, canCreateAdmin, onClose, onCreated }: CreateModalProps) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<TeamTab>(defaultRole)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setUsername('')
      setEmail('')
      setPassword('')
      setError(null)
      setRole(canCreateAdmin ? defaultRole : 'USER')
    }
  }

  const effectiveRole: TeamTab = canCreateAdmin ? role : 'USER'

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const payload = { username: username.trim(), email: email.trim(), password }
      const created = await CREATORS[effectiveRole](payload)
      onCreated(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} title={`Create ${SINGULAR[effectiveRole]}`} onClose={onClose}>
      <form className="team-modal-form" onSubmit={onSubmit}>
        {error && <Banner tone="danger" title="Could not create account">{error}</Banner>}
        {canCreateAdmin && (
          <Field label="Role">
            <div className="team-role-choice" role="radiogroup">
              {TEAM_TABS.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={role === r}
                  className={`team-role-option${role === r ? ' is-active' : ''}`}
                  onClick={() => setRole(r)}
                >
                  <TabIcon tab={r} />
                  <span>
                    <strong>{ROLE_LABELS[r]}</strong>
                    <small>{ROLE_HINTS[r]}</small>
                  </span>
                </button>
              ))}
            </div>
          </Field>
        )}
        <Field label="Username" hint="3–150 characters">
          <Input value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={150} required autoFocus />
        </Field>
        <Field label="Email" hint="Used when sending emails">
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} required />
        </Field>
        <Field label="Password" hint="6–72 characters">
          <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} maxLength={72} required />
        </Field>
        <div className="team-modal-actions">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" icon={<UserPlus size={16} />} loading={submitting}>
            Create {SINGULAR[effectiveRole]}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

interface EditModalProps {
  target: AppUser | null
  onClose: () => void
  onSaved: (user: AppUser) => void
}

function EditAccountModal({ target, onClose, onSaved }: EditModalProps) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [active, setActive] = useState<'active' | 'disabled'>('active')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [prevTarget, setPrevTarget] = useState(target)
  if (target !== prevTarget) {
    setPrevTarget(target)
    if (target) {
      setUsername(target.username)
      setEmail(target.email)
      setPassword('')
      setActive(target.is_active ? 'active' : 'disabled')
      setError(null)
    }
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!target) return
    setError(null)
    setSubmitting(true)
    try {
      const payload: UpdateAccount = {}
      if (username.trim() !== target.username) payload.username = username.trim()
      if (email.trim().toLowerCase() !== target.email.toLowerCase()) payload.email = email.trim()
      if (password) payload.password = password
      const isActive = active === 'active'
      if (isActive !== target.is_active) payload.is_active = isActive
      const saved = Object.keys(payload).length ? await api.updateUser(target.id, payload) : target
      onSaved(saved)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={target !== null} title={`Edit ${target ? ROLE_LABELS[target.role].toLowerCase() : 'account'}`} onClose={onClose}>
      <form className="team-modal-form" onSubmit={onSubmit}>
        {error && <Banner tone="danger" title="Could not update account">{error}</Banner>}
        <Field label="Username" hint="3–150 characters">
          <Input value={username} onChange={(e) => setUsername(e.target.value)} minLength={3} maxLength={150} required autoFocus />
        </Field>
        <Field label="Email">
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} required />
        </Field>
        <Field label="New password" hint="Leave blank to keep the current password">
          <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} maxLength={72} />
        </Field>
        <Field label="Status">
          <Select<'active' | 'disabled'>
            value={active}
            onChange={setActive}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'disabled', label: 'Disabled' },
            ]}
            aria-label="Account status"
          />
        </Field>
        <div className="team-modal-actions">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" icon={<Save size={16} />} loading={submitting}>Save changes</Button>
        </div>
      </form>
    </Modal>
  )
}

interface DeleteModalProps {
  target: AppUser | null
  onClose: () => void
  onDeleted: (user: AppUser) => void
}

function DeleteAccountModal({ target, onClose, onDeleted }: DeleteModalProps) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [prevTarget, setPrevTarget] = useState(target)
  if (target !== prevTarget) {
    setPrevTarget(target)
    setError(null)
  }

  const onConfirm = async () => {
    if (!target) return
    setError(null)
    setSubmitting(true)
    try {
      await api.deleteUser(target.id)
      onDeleted(target)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete account')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={target !== null} title="Delete account" onClose={onClose}>
      <div className="team-modal-form">
        {error && <Banner tone="danger" title="Could not delete account">{error}</Banner>}
        <p className="team-delete-text">
          Permanently delete <strong>{target?.username}</strong> ({target?.email})? They will be signed out and this cannot be undone.
        </p>
        <div className="team-modal-actions">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="button" variant="danger" icon={<Trash2 size={16} />} loading={submitting} onClick={onConfirm}>Delete</Button>
        </div>
      </div>
    </Modal>
  )
}

export function TeamPage() {
  const { isSuperAdmin } = useAuth()
  const { tick, refresh } = useTicker()
  const [tab, setTab] = useState<TeamTab>('USER')
  const [modalOpen, setModalOpen] = useState(false)
  const [success, setSuccess] = useState<{ title: string; text: string } | null>(null)
  const [editTarget, setEditTarget] = useState<AppUser | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null)

  const activeTab: TeamTab = isSuperAdmin ? tab : 'USER'

  const openModal = useCallback(() => {
    setSuccess(null)
    setModalOpen(true)
  }, [])
  const closeModal = useCallback(() => setModalOpen(false), [])

  const onCreated = useCallback(
    (user: AppUser) => {
      setModalOpen(false)
      setSuccess({ title: 'Account created', text: `${ROLE_LABELS[user.role]} "${user.username}" created.` })
      setTab(user.role)
      refresh()
    },
    [refresh],
  )

  const openEdit = useCallback((user: AppUser) => {
    setSuccess(null)
    setEditTarget(user)
  }, [])
  const openDelete = useCallback((user: AppUser) => {
    setSuccess(null)
    setDeleteTarget(user)
  }, [])

  const onSaved = useCallback(
    (user: AppUser) => {
      setEditTarget(null)
      setSuccess({ title: 'Account updated', text: `${ROLE_LABELS[user.role]} "${user.username}" updated.` })
      refresh()
    },
    [refresh],
  )

  const onDeleted = useCallback(
    (user: AppUser) => {
      setDeleteTarget(null)
      setSuccess({ title: 'Account deleted', text: `${ROLE_LABELS[user.role]} "${user.username}" deleted.` })
      refresh()
    },
    [refresh],
  )

  useEffect(() => {
    if (!success) return
    const id = window.setTimeout(() => setSuccess(null), 5000)
    return () => window.clearTimeout(id)
  }, [success])

  return (
    <div className="page team-page">
      <PageHeader
        eyebrow="Access control"
        title="Team"
        description={isSuperAdmin ? 'Manage super admins, administrators and users.' : 'Manage the users who submit emails and track status.'}
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={16} />} onClick={refresh}>Refresh</Button>
            <Button icon={<UserPlus size={16} />} onClick={openModal}>Create user</Button>
          </>
        }
      />

      {success && <Banner tone="success" title={success.title}>{success.text}</Banner>}

      {isSuperAdmin && (
        <div className="team-tabs-wrap">
          <div className="team-tabs" role="tablist">
            {TEAM_TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={activeTab === t}
                className={`team-tab${activeTab === t ? ' is-active' : ''}`}
                onClick={() => setTab(t)}
              >
                <TabIcon tab={t} />
                {TAB_LABELS[t]}
              </button>
            ))}
          </div>
        </div>
      )}

      <UserListPanel key={activeTab} kind={activeTab} tick={tick} onCreate={openModal} onEdit={openEdit} onDelete={openDelete} />

      <CreateAccountModal
        open={modalOpen}
        defaultRole={activeTab}
        canCreateAdmin={isSuperAdmin}
        onClose={closeModal}
        onCreated={onCreated}
      />
      <EditAccountModal target={editTarget} onClose={() => setEditTarget(null)} onSaved={onSaved} />
      <DeleteAccountModal target={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={onDeleted} />
    </div>
  )
}
