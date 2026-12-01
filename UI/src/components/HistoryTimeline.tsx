import { History } from 'lucide-react'
import type { WorkflowCheckpoint } from '../types'
import { formatDate } from '../format'
import { Badge, Card, EmptyState } from './ui'

function json(value: unknown) {
  return JSON.stringify(value, null, 2)
}

export function HistoryTimeline({ history }: { history: WorkflowCheckpoint[] }) {
  if (history.length === 0) {
    return (
      <Card title="Checkpoint history">
        <EmptyState icon={<History size={26} strokeWidth={1.8} />} title="No checkpoints yet" description="Nothing has been stored for this thread." />
      </Card>
    )
  }

  return (
    <Card title={`Checkpoint history · ${history.length}`} subtitle="One checkpoint is saved after every super-step. Oldest first.">
      <ol className="timeline">
        {history.map((cp, index) => (
          <li key={cp.checkpoint_id ?? index} className="timeline-item">
            <div className="timeline-head">
              <strong>Step {cp.step ?? '?'}</strong>
              <Badge tone="violet">{cp.source ?? 'unknown'}</Badge>
              <span className="muted small">{cp.created_at ? formatDate(cp.created_at) : ''}</span>
            </div>
            <div className="small">
              next: {cp.next.length ? cp.next.map((n) => <code key={n}>{n}</code>) : <span className="muted">— (finished)</span>}
            </div>
            {cp.tasks.length > 0 && (
              <ul className="tasks">
                {cp.tasks.map((task) => (
                  <li key={task.id}>
                    <code>{task.name}</code>
                    {task.error && <span className="error"> error: {task.error}</span>}
                    {task.interrupts.length > 0 && <Badge tone="warning" dot>interrupted</Badge>}
                    {task.result != null && (
                      <details className="details">
                        <summary>result</summary>
                        <pre className="code-block">{json(task.result)}</pre>
                      </details>
                    )}
                    {task.interrupts.length > 0 && (
                      <details className="details">
                        <summary>interrupt payload</summary>
                        <pre className="code-block">{json(task.interrupts)}</pre>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <details className="details">
              <summary>state values</summary>
              <pre className="code-block">{json(cp.values)}</pre>
            </details>
            <div className="muted tiny">checkpoint_id: {cp.checkpoint_id}</div>
          </li>
        ))}
      </ol>
    </Card>
  )
}
