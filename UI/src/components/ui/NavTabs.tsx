import type { ReactNode } from 'react'

export interface NavTab<K extends string> {
  key: K
  label: string
  icon: ReactNode
  badge?: number
}

export function NavTabs<K extends string>({ tabs, active, onChange }: { tabs: NavTab<K>[]; active: K; onChange: (key: K) => void }) {
  return (
    <nav className="nav-tabs" role="tablist" aria-label="Main navigation">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === active}
          className={`nav-tab${tab.key === active ? ' is-active' : ''}`}
          onClick={() => onChange(tab.key)}
        >
          <span className="nav-tab-icon">{tab.icon}</span>
          <span>{tab.label}</span>
          {tab.badge ? <span className="nav-tab-badge">{tab.badge}</span> : null}
        </button>
      ))}
    </nav>
  )
}
