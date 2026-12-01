export interface DistributionItem<K extends string> {
  key: K
  label: string
  value: number
  color: string
}

/** Stacked proportion bar with a clickable legend. */
export function DistributionBar<K extends string>({ items, onSelect }: { items: DistributionItem<K>[]; onSelect?: (key: K) => void }) {
  const total = items.reduce((sum, item) => sum + item.value, 0)
  return (
    <div className="dist">
      <div className="dist-bar" role="img" aria-label="Distribution">
        {total === 0 ? (
          <span className="dist-empty" />
        ) : (
          items
            .filter((item) => item.value > 0)
            .map((item) => (
              <span key={item.key} className="dist-seg" style={{ flexGrow: item.value, background: item.color }} title={`${item.label}: ${item.value}`} />
            ))
        )}
      </div>
      <ul className="dist-legend">
        {items.map((item) => {
          const pct = total ? Math.round((item.value / total) * 100) : 0
          return (
            <li key={item.key}>
              <button type="button" className="dist-row" onClick={onSelect ? () => onSelect(item.key) : undefined} disabled={!onSelect}>
                <span className="dist-dot" style={{ background: item.color }} />
                <span className="dist-label">{item.label}</span>
                <span className="dist-track">
                  <span className="dist-fill" style={{ width: `${pct}%`, background: item.color }} />
                </span>
                <span className="dist-value">{item.value}</span>
                <span className="dist-pct">{pct}%</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
