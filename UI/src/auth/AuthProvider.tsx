import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api, setAuthToken, setRefreshHandler, setUnauthorizedHandler } from '../api'
import type { Credentials, LoginResponse } from '../api'
import { AuthContext } from './authContext'
import type { AuthUser } from './authContext'

const STORAGE_KEY = 'email-agent.auth'

function loadStored(): AuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthUser
    if (!parsed.token || !parsed.refreshToken || !parsed.email || parsed.refreshExpiresAt <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

function toAuthUser(res: LoginResponse): AuthUser {
  const now = Date.now()
  return {
    token: res.access_token,
    username: res.username,
    email: res.email,
    role: res.role,
    expiresAt: now + res.expires_in * 1000,
    refreshToken: res.refresh_token,
    refreshExpiresAt: now + res.refresh_expires_in * 1000,
  }
}

// Refresh this long before the access token expires.
const REFRESH_LEAD_MS = 60_000

const initial = loadStored()
setAuthToken(initial?.token ?? null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(initial)

  const logout = useCallback(() => {
    const refreshToken = loadStored()?.refreshToken
    if (refreshToken) api.logout(refreshToken).catch(() => {})
    localStorage.removeItem(STORAGE_KEY)
    setAuthToken(null)
    setUser(null)
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`)
  }, [])

  const store = useCallback((next: AuthUser) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setAuthToken(next.token)
    setUser(next)
  }, [])

  const login = useCallback(
    async (credentials: Credentials) => store(toAuthUser(await api.login(credentials))),
    [store],
  )

  const refresh = useCallback(async (): Promise<string | null> => {
    const current = loadStored()
    if (!current) return null
    try {
      const next = toAuthUser(await api.refresh(current.refreshToken))
      store(next)
      return next.token
    } catch {
      return null
    }
  }, [store])

  useEffect(() => {
    setUnauthorizedHandler(logout)
    setRefreshHandler(refresh)
    return () => {
      setUnauthorizedHandler(null)
      setRefreshHandler(null)
    }
  }, [logout, refresh])

  // Renew silently shortly before expiry; log out only if the refresh fails.
  useEffect(() => {
    if (!user) return
    const delay = Math.max(0, user.expiresAt - Date.now() - REFRESH_LEAD_MS)
    const timer = window.setTimeout(async () => {
      if (!(await refresh())) logout()
    }, delay)
    return () => window.clearTimeout(timer)
  }, [user, refresh, logout])

  const value = useMemo(
    () => ({
      user,
      isAdmin: user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN',
      isSuperAdmin: user?.role === 'SUPER_ADMIN',
      login,
      logout,
    }),
    [user, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
