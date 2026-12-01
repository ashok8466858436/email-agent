import type { HTMLAttributes, ReactNode } from 'react'

interface Props extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  padded?: boolean
}

export function Card({ title, subtitle, actions, padded = true, className = '', children, ...rest }: Props) {
  return (
    <section className={`card ${padded ? '' : 'card-flush'} ${className}`.trim()} {...rest}>
      {(title || actions) && (
        <header className="card-header">
          <div>
            {title && <h3 className="card-title">{title}</h3>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
