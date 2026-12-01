import type {
  ApprovalRequest,
  EmailDetail,
  EmailProcessResponse,
  EmailRequest,
  EmailPage,
  EmailStatus,
  EmailSummary,
  EmailType,
  GraphStructure,
  SearchParams,
  SortOrder,
  Workflow,
} from './types'

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'USER'

export interface LoginResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
  refresh_expires_in: number
  username: string
  email: string
  role: UserRole
}

export interface AppUser {
  id: number
  username: string
  email: string
  role: UserRole
  created_by: number | null
  is_active: boolean
  created_at: string
}

export interface Credentials {
  email: string
  password: string
}

export interface NewAccount extends Credentials {
  username: string
}

export interface UpdateAccount {
  username?: string
  email?: string
  password?: string
  is_active?: boolean
}

export interface UserPage {
  items: AppUser[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export type UserSortKey = 'username' | 'email' | 'is_active' | 'created_at'

export interface UserSearchParams {
  page: number
  pageSize: number
  search?: string
  isActive?: boolean
  sortBy: UserSortKey
  order: SortOrder
}

function userQuery(params: UserSearchParams) {
  const query = new URLSearchParams({
    page: String(params.page),
    page_size: String(params.pageSize),
    sort_by: params.sortBy,
    order: params.order,
  })
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.isActive !== undefined) query.set('is_active', String(params.isActive))
  return query
}

let authToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAuthToken(token: string | null) {
  authToken = token
}

let onRefresh: (() => Promise<string | null>) | null = null
let refreshInFlight: Promise<string | null> | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

export function setRefreshHandler(handler: (() => Promise<string | null>) | null) {
  onRefresh = handler
}

// Concurrent 401s share a single refresh call.
function refreshAccessToken(): Promise<string | null> {
  if (!onRefresh) return Promise.resolve(null)
  refreshInFlight ??= onRefresh().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/refresh', '/auth/logout']

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response = await send(path, init)
  if (response.status === 401 && authToken && !PUBLIC_AUTH_PATHS.includes(path)) {
    const token = await refreshAccessToken()
    if (token) response = await send(path, init)
    if (response.status === 401) onUnauthorized?.()
  }
  return parse<T>(response)
}

function send(path: string, init?: RequestInit) {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...init?.headers,
    },
  })
}

async function parse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`
    try {
      const body = await response.json()
      if (typeof body?.detail === 'string') message = body.detail
      else if (body?.detail) message = JSON.stringify(body.detail)
    } catch {
      // Response had no JSON body.
    }
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

const encode = encodeURIComponent

export const api = {
  newThreadId: () =>
    request<{ thread_id: string }>('/emails/thread-id', { cache: 'no-store' }),
  listEmails: (limit = 50, offset = 0) =>
    request<EmailSummary[]>(`/emails?limit=${limit}&offset=${offset}`),
  searchEmails: (params: SearchParams) => {
    const query = new URLSearchParams({
      page: String(params.page),
      page_size: String(params.pageSize),
      sort_by: params.sortBy,
      order: params.order,
    })
    if (params.search?.trim()) query.set('search', params.search.trim())
    if (params.status) query.set('status', params.status)
    if (params.emailType) query.set('email_type', params.emailType)
    if (params.sender?.trim()) query.set('sender', params.sender.trim())
    if (params.subject?.trim()) query.set('subject', params.subject.trim())
    if (params.threadId?.trim()) query.set('thread_id', params.threadId.trim())
    return request<EmailPage>(`/emails/search?${query}`)
  },
  getEmailStats: () =>
    request<{ total: number; by_status: Record<EmailStatus, number>; by_type: Record<EmailType, number> }>(
      '/emails/stats',
    ),
  getEmail: (threadId: string) => request<EmailDetail>(`/emails/${encode(threadId)}`),
  getGraph: () => request<GraphStructure>('/graph'),
  getWorkflow: (threadId: string) =>
    request<Workflow>(`/graph/threads/${encode(threadId)}/workflow`),
  sendEmail: (payload: EmailRequest) =>
    request<EmailProcessResponse>('/emails/sent', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approve: (threadId: string, payload: ApprovalRequest) =>
    request<EmailProcessResponse>(`/emails/${encode(threadId)}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: Credentials) =>
    request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  refresh: (refresh_token: string) =>
    request<LoginResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token }),
    }),
  logout: (refresh_token: string) =>
    send('/auth/logout', { method: 'POST', body: JSON.stringify({ refresh_token }) }),
  me: () => request<AppUser>('/auth/me'),
  searchAdmins: (params: UserSearchParams) => request<UserPage>(`/auth/admins?${userQuery(params)}`),
  createAdmin: (payload: NewAccount) =>
    request<AppUser>('/auth/admins', { method: 'POST', body: JSON.stringify(payload) }),
  searchSuperAdmins: (params: UserSearchParams) =>
    request<UserPage>(`/auth/super-admins?${userQuery(params)}`),
  createSuperAdmin: (payload: NewAccount) =>
    request<AppUser>('/auth/super-admins', { method: 'POST', body: JSON.stringify(payload) }),
  searchUsers: (params: UserSearchParams) => request<UserPage>(`/auth/users?${userQuery(params)}`),
  createUser: (payload: NewAccount) =>
    request<AppUser>('/auth/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id: number, payload: UpdateAccount) =>
    request<AppUser>(`/auth/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id: number) => request<void>(`/auth/users/${id}`, { method: 'DELETE' }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<void>('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
}
