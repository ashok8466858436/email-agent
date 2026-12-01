import { createContext, useContext } from 'react'
import type { Credentials, UserRole } from '../api'

export interface AuthUser {
  token: string
  username: string
  email: string
  role: UserRole
  expiresAt: number
  refreshToken: string
  refreshExpiresAt: number
}

export interface AuthState {
  user: AuthUser | null
  isAdmin: boolean
  isSuperAdmin: boolean
  login: (credentials: Credentials) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
