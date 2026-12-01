import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, PauseCircle } from 'lucide-react'

type Tone = 'info' | 'warning' | 'success' | 'danger'

const ICONS: Record<Tone, ReactNode> = {
  info: <Info size={18} />,
  warning: <PauseCircle size={18} />,
  success: <CircleCheck size={18} />,
  danger: <CircleAlert size={18} />,
}

export function Banner({ tone = 'info', title, children }: { tone?: Tone; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <span className="banner-icon">{ICONS[tone]}</span>
      <div>
        {title && <strong className="banner-title">{title}</strong>}
        {children && <div className="banner-body">{children}</div>}
      </div>
    </div>
  )
}
