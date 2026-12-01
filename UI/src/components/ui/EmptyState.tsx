import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'

export function EmptyState({ icon = <Inbox size={26} strokeWidth={1.8} />, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h4>{title}</h4>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}
