import type { ReactNode } from 'react'

type Tone = 'indigo' | 'amber' | 'emerald' | 'slate'

interface Props {
  label: string
  value: ReactNode
  icon: ReactNode
  tone?: Tone
  hint?: ReactNode
  active?: boolean
  onClick?: () => void
}

export function StatCard({ label, value, icon, tone = 'indigo', hint, active, onClick }: Props) {
  return (
    <button type="button" className={`stat-card stat-${tone}${active ? ' is-active' : ''}`} onClick={onClick} disabled={!onClick}>
      <span className="stat-glow" aria-hidden />
      <span className="stat-top">
        <span className="stat-label">{label}</span>
        <span className="stat-icon">{icon}</span>
      </span>
      <span className="stat-value">{value}</span>
      {hint && <span className="stat-hint">{hint}</span>}
    </button>
  )
}
