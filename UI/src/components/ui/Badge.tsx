import type { ReactNode } from 'react'
import type { EmailStatus, EmailType } from '../../types'
import { humanize } from '../../format'

type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'violet' | 'pink'

export function Badge({ tone = 'neutral', dot = false, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`badge badge-${tone}`}>
      {dot && <span className="badge-dot" />}
      {children}
    </span>
  )
}

const STATUS_TONE: Record<EmailStatus, Tone> = {
  RECEIVED: 'info',
  PENDING_APPROVAL: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  REPLIED: 'success',
  IGNORED: 'neutral',
}

const TYPE_TONE: Record<EmailType, Tone> = {
  COMPLAINT: 'danger',
  PROMOTIONAL: 'violet',
  WISH: 'pink',
  OTHER: 'neutral',
}

export function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]} dot>
      {humanize(status)}
    </Badge>
  )
}

export function TypeBadge({ type }: { type: EmailType | null }) {
  return <Badge tone={type ? TYPE_TONE[type] : 'neutral'}>{type ? humanize(type) : 'Unclassified'}</Badge>
}
