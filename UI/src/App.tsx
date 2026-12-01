import { Inbox, KeyRound, LayoutDashboard, LogOut, RefreshCw, Sparkles, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { useAuth } from './auth/authContext'
import { ChangePasswordModal } from './components/ChangePasswordModal'
import { Banner, NavTabs } from './components/ui'
import type { NavTab } from './components/ui'
import { useEmailStats } from './hooks/useEmailStats'
import { useHashRoute } from './hooks/useHashRoute'
import { RefreshContext } from './hooks/refreshContext'
import { StatsContext } from './hooks/statsContext'
import { DashboardPage } from './pages/DashboardPage'
import { EmailConsolePage } from './pages/EmailConsolePage'
import { LoginPage } from './pages/LoginPage'
import { TeamPage } from './pages/TeamPage'
import { ThreadPage } from './pages/ThreadPage'
import type { EmailStatus, GraphStructure } from './types'

type TabKey = 'dashboard' | 'emails' | 'team'

const ROLE_LABEL = { SUPER_ADMIN: 'Super Admin', ADMIN: 'Admin', USER: 'User' } as const

export default function App() {
  const { user } = useAuth()
  if (!user) return <LoginPage />
  return <AuthenticatedApp key={user.username} />
}

function AuthenticatedApp() {
  const { user, isAdmin, logout } = useAuth()
  const { route, navigate } = useHashRoute()
  const [graph, setGraph] = useState<GraphStructure | null>(null)
  const [graphError, setGraphError] = useState<string | null>(null)
  const [signal, setSignal] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [statsTick, setStatsTick] = useState(0)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const stats = useEmailStats(signal + statsTick)
  const statsValue = useMemo(() => ({ stats, reload: () => setStatsTick((t) => t + 1) }), [stats])

  useEffect(() => {
    if (!isAdmin) return
    api
      .getGraph()
      .then((g) => {
        setGraph(g)
        setGraphError(null)
      })
      .catch((err: unknown) => setGraphError(err instanceof Error ? err.message : String(err)))
  }, [signal, isAdmin])

  useEffect(() => {
    if (route.name === 'team' && !isAdmin) navigate({ name: 'dashboard' })
  }, [route.name, isAdmin, navigate])

  const refreshAll = () => {
    setSignal((s) => s + 1)
    setSpinning(true)
    window.setTimeout(() => setSpinning(false), 700)
  }

  const pending = stats?.byStatus.PENDING_APPROVAL ?? 0
  const tabs: NavTab<TabKey>[] = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
    { key: 'emails', label: 'Email Console', icon: <Inbox size={17} />, badge: pending > 0 ? pending : undefined },
    ...(isAdmin ? [{ key: 'team' as const, label: 'Team', icon: <Users size={17} /> }] : []),
  ]
  const activeTab: TabKey = route.name === 'dashboard' ? 'dashboard' : route.name === 'team' ? 'team' : 'emails'

  const openThread = (threadId: string) => navigate({ name: 'thread', threadId })
  const openConsole = (status?: EmailStatus) => navigate({ name: 'emails', status })

  return (
    <div className="app-shell">
      <div className="app-backdrop" aria-hidden="true" />
      <header className="navbar">
        <div className="navbar-inner">
          <button type="button" className="brand" onClick={() => navigate({ name: 'dashboard' })}>
            <span className="brand-mark"><Sparkles size={20} strokeWidth={2.2} /></span>
            <span className="brand-text">
              Mail<span className="brand-accent">ora</span>
            </span>
          </button>
          <NavTabs tabs={tabs} active={activeTab} onChange={(key) => navigate({ name: key })} />
          <div className="navbar-actions">
            <button
              type="button"
              className={`refresh-btn${spinning ? ' is-spinning' : ''}`}
              onClick={refreshAll}
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw size={16} strokeWidth={2.2} />
              <span>Refresh</span>
            </button>
            <div className="navbar-status" title={graphError ? 'App is offline' : 'App is online'}>
              <span className={`live-dot${graphError ? ' is-down' : ''}`} />
              App status
            </div>
            <div className="user-chip" title={`Signed in as ${user?.username}`}>
              <span className="user-chip-avatar">{user?.username.slice(0, 1).toUpperCase()}</span>
              <span className="user-chip-meta">
                <span className="user-chip-name">{user?.username}</span>
                <span className={`role-pill role-${user?.role.toLowerCase()}`}>{user ? ROLE_LABEL[user.role] : ''}</span>
              </span>
              <button type="button" className="logout-btn" onClick={() => setPasswordOpen(true)} title="Change password" aria-label="Change password">
                <KeyRound size={15} strokeWidth={2.2} />
              </button>
              <button type="button" className="logout-btn" onClick={logout} title="Sign out" aria-label="Sign out">
                <LogOut size={15} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        </div>
      </header>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} onChanged={logout} />
      <RefreshContext.Provider value={signal}>
        <StatsContext.Provider value={statsValue}>
        <main className="container">
          {graphError && <Banner tone="danger" title="Failed to load workflow graph">{graphError}</Banner>}
          {route.name === 'dashboard' && <DashboardPage onOpen={openThread} onOpenConsole={openConsole} />}
          {route.name === 'emails' && (
            <EmailConsolePage key={route.status ?? 'all'} initialStatus={route.status} onOpen={openThread} />
          )}
          {route.name === 'thread' && (
            <ThreadPage key={route.threadId} threadId={route.threadId} graph={graph} isAdmin={isAdmin} onBack={() => openConsole()} />
          )}
          {route.name === 'team' && (isAdmin ? <TeamPage /> : <Banner tone="warning" title="Restricted">Only admins can manage the team.</Banner>)}
        </main>
        </StatsContext.Provider>
      </RefreshContext.Provider>
      <footer className="footer">LangGraph · FastAPI · Postgres checkpointer</footer>
    </div>
  )
}
