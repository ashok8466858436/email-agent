import { ArrowRight, Ban, ChevronRight, CircleCheck, Hourglass, Inbox, Mail, RefreshCw, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { NewEmailForm } from '../components/NewEmailForm'
import {
  Avatar,
  Button,
  Card,
  DistributionBar,
  EmptyState,
  Modal,
  Spinner,
  StatCard,
  StatusBadge,
  TypeBadge,
} from '../components/ui'
import type { DistributionItem } from '../components/ui'
import { formatRelative, humanize } from '../format'
import { STATUSES, TYPES } from '../hooks/useEmailStats'
import { useStats } from '../hooks/statsContext'
import { useTicker } from '../hooks/useTicker'
import type { EmailStatus, EmailSummary, EmailType } from '../types'


const STATUS_COLORS: Record<EmailStatus, string> = {
  RECEIVED: 'var(--info)',
  PENDING_APPROVAL: 'var(--warning)',
  APPROVED: 'var(--primary)',
  REJECTED: 'var(--danger)',
  REPLIED: 'var(--success)',
  IGNORED: 'var(--text-3)',
}

const TYPE_COLORS: Record<EmailType, string> = {
  COMPLAINT: 'var(--danger)',
  PROMOTIONAL: 'var(--violet)',
  WISH: 'var(--pink)',
  OTHER: 'var(--info)',
}

interface Props {
  onOpen: (threadId: string) => void
  onOpenConsole: (status?: EmailStatus) => void
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardPage({ onOpen, onOpenConsole }: Props) {
  const { tick, refresh: refreshList } = useTicker()
  const { stats, reload: reloadStats } = useStats()
  const refresh = () => {
    refreshList()
    reloadStats()
  }
  const [recent, setRecent] = useState<EmailSummary[] | null>(null)
  const [composeOpen, setComposeOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .searchEmails({ page: 1, pageSize: 6, sortBy: 'updated_at', order: 'desc' })
      .then((data) => {
        if (!cancelled) setRecent(data.items)
      })
      .catch(() => {
        if (!cancelled) setRecent((r) => r ?? [])
      })
    return () => {
      cancelled = true
    }
  }, [tick])

  const n = (s: EmailStatus) => stats?.byStatus[s] ?? 0
  const total = stats?.total ?? 0
  const pending = n('PENDING_APPROVAL')
  const replied = n('REPLIED')
  const closed = n('IGNORED') + n('REJECTED')
  const automation = total ? Math.round(((replied + n('IGNORED')) / total) * 100) : 0

  const statusItems: DistributionItem<EmailStatus>[] = STATUSES.map((s) => ({
    key: s,
    label: humanize(s),
    value: n(s),
    color: STATUS_COLORS[s],
  }))
  const typeItems: DistributionItem<EmailType>[] = TYPES.map((t) => ({
    key: t,
    label: humanize(t),
    value: stats?.byType[t] ?? 0,
    color: TYPE_COLORS[t],
  }))

  const fmt = (v: number) => (stats ? v.toLocaleString() : '—')

  return (
    <div className="page">
      <section className="dash-hero">
        <div className="dash-hero-orb orb-a" />
        <div className="dash-hero-orb orb-b" />
        <div className="dash-hero-content">
          <span className="dash-hero-eyebrow">
            <span className="live-dot" /> Live · click Refresh for latest
          </span>
          <h1 className="dash-hero-title">{greeting()} 👋</h1>
          <p className="dash-hero-text">
            {pending > 0 ? (
              <>
                <strong>{pending}</strong> {pending === 1 ? 'thread is' : 'threads are'} waiting for your approval.
              </>
            ) : (
              'All caught up — no threads are waiting for human approval.'
            )}
          </p>
          <div className="dash-hero-actions">
            <Button size="lg" variant="secondary" icon={<Send size={17} />} onClick={() => setComposeOpen(true)}>
              New email
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="hero-ghost"
              icon={<ArrowRight size={17} />}
              onClick={() => onOpenConsole(pending > 0 ? 'PENDING_APPROVAL' : undefined)}
            >
              {pending > 0 ? 'Review pending' : 'Open console'}
            </Button>
          </div>
        </div>
        <div className="dash-hero-metric">
          <span className="dash-hero-metric-value">{stats ? `${automation}%` : '—'}</span>
          <span className="dash-hero-metric-label">Handled automatically</span>
          <span className="dash-hero-ring" style={{ ['--pct' as string]: `${automation}%` }} />
        </div>
      </section>

      <div className="stats-grid">
        <StatCard label="Total threads" value={fmt(total)} icon={<Mail size={20} />} tone="indigo" hint="All processed emails" onClick={() => onOpenConsole()} />
        <StatCard label="Pending approval" value={fmt(pending)} icon={<Hourglass size={20} />} tone="amber" hint="Paused at human review" onClick={() => onOpenConsole('PENDING_APPROVAL')} />
        <StatCard label="Replied" value={fmt(replied)} icon={<CircleCheck size={20} />} tone="emerald" hint="Responses sent" onClick={() => onOpenConsole('REPLIED')} />
        <StatCard label="Closed" value={fmt(closed)} icon={<Ban size={20} />} tone="slate" hint="Ignored or rejected" onClick={() => onOpenConsole('IGNORED')} />
      </div>

      <div className="dash-grid">
        <Card className="dash-card">
          <div className="dash-card-head">
            <div>
              <h3 className="dash-card-title">Status pipeline</h3>
              <p className="dash-card-sub">Where every thread sits in the workflow</p>
            </div>
          </div>
          {stats ? <DistributionBar items={statusItems} onSelect={(s) => onOpenConsole(s)} /> : <div className="dash-loading"><Spinner /></div>}
        </Card>
        <Card className="dash-card">
          <div className="dash-card-head">
            <div>
              <h3 className="dash-card-title">Classification mix</h3>
              <p className="dash-card-sub">How the LLM categorised incoming mail</p>
            </div>
          </div>
          {stats ? <DistributionBar items={typeItems} /> : <div className="dash-loading"><Spinner /></div>}
        </Card>
      </div>

      <Card className="dash-card">
        <div className="dash-card-head">
          <div>
            <h3 className="dash-card-title">Recent activity</h3>
            <p className="dash-card-sub">Latest updated threads</p>
          </div>
          <div className="dash-card-actions">
            <Button size="sm" variant="ghost" icon={<RefreshCw size={15} />} onClick={refresh}>Refresh</Button>
            <Button size="sm" variant="secondary" icon={<ArrowRight size={15} />} onClick={() => onOpenConsole()}>View all</Button>
          </div>
        </div>
        {recent === null ? (
          <div className="dash-loading"><Spinner /></div>
        ) : recent.length === 0 ? (
          <EmptyState
            icon={<Inbox size={26} strokeWidth={1.8} />}
            title="No emails yet"
            description="Send a test email to see the agent in action."
            action={<Button onClick={() => setComposeOpen(true)}>New email</Button>}
          />
        ) : (
          <ul className="activity-list">
            {recent.map((e) => (
              <li key={e.thread_id}>
                <button type="button" className="activity-item" onClick={() => onOpen(e.thread_id)}>
                  <Avatar email={e.sender} size={40} />
                  <span className="activity-main">
                    <span className="activity-subject">{e.subject || '(no subject)'}</span>
                    <span className="activity-meta">{e.sender}</span>
                  </span>
                  <span className="activity-badges">
                    {e.email_type && <TypeBadge type={e.email_type} />}
                    <StatusBadge status={e.status} />
                  </span>
                  <span className="activity-time">{formatRelative(e.updated_at)}</span>
                  <ChevronRight className="activity-chevron" size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={composeOpen} title="Send a new email" onClose={() => setComposeOpen(false)}>
        <NewEmailForm
          onCancel={() => setComposeOpen(false)}
          onCreated={(threadId) => {
            setComposeOpen(false)
            onOpen(threadId)
          }}
        />
      </Modal>
    </div>
  )
}
