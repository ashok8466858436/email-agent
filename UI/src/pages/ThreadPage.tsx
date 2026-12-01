import { ArrowLeft, PenLine, RefreshCw, TriangleAlert } from 'lucide-react'
import { useCallback } from 'react'
import { api } from '../api'
import { ApprovalPanel } from '../components/ApprovalPanel'
import { HistoryTimeline } from '../components/HistoryTimeline'
import { WorkflowGraph } from '../components/WorkflowGraph'
import { Avatar, Banner, Button, Card, CopyButton, EmptyState, Spinner, StatusBadge, TypeBadge } from '../components/ui'
import { formatDate, formatRelative } from '../format'
import { usePolling } from '../hooks/usePolling'
import { useStats } from '../hooks/statsContext'
import type { GraphStructure } from '../types'


interface Props {
  threadId: string
  graph: GraphStructure | null
  onBack: () => void
  isAdmin: boolean
}

export function ThreadPage({ threadId, graph, onBack, isAdmin }: Props) {
  const loadEmail = useCallback(() => api.getEmail(threadId), [threadId])
  const loadWorkflow = useCallback(() => api.getWorkflow(threadId), [threadId])
  const email = usePolling(loadEmail)
  const workflow = usePolling(isAdmin ? loadWorkflow : null)

  const { reload: reloadStats } = useStats()
  const refreshAll = () => {
    email.refresh()
    workflow.refresh()
    reloadStats()
  }

  const back = (
    <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} onClick={onBack}>
      Back to console
    </Button>
  )

  if (email.error && !email.data) {
    return (
      <div className="page">
        {back}
        <Card>
          <EmptyState
            icon={<TriangleAlert size={26} strokeWidth={1.8} />}
            title="Couldn't load this thread"
            description={email.error}
            action={<Button variant="secondary" onClick={refreshAll}>Try again</Button>}
          />
        </Card>
      </div>
    )
  }

  if (!email.data) {
    return (
      <div className="page">
        {back}
        <div className="page-loading">
          <Spinner size={28} />
          <span>Loading thread…</span>
        </div>
      </div>
    )
  }

  const detail = email.data
  const wf = workflow.data
  const finished = wf?.has_checkpoints && wf.next.length === 0

  return (
    <div className="page">
      <div className="page-topbar">{back}</div>

      <Card className="hero-card">
        <div className="hero">
          <Avatar email={detail.sender} size={56} />
          <div className="hero-body">
            <div className="hero-badges">
              <StatusBadge status={detail.status} />
              <TypeBadge type={detail.email_type} />
            </div>
            <h1 className="hero-title">{detail.subject}</h1>
            <p className="hero-sub">
              from <strong>{detail.sender}</strong> · updated {formatRelative(detail.updated_at)}
            </p>
          </div>
          <div className="hero-actions">
            <Button variant="secondary" size="sm" icon={<RefreshCw size={15} />} loading={email.loading || workflow.loading} onClick={refreshAll}>
              Refresh
            </Button>
          </div>
        </div>
        <dl className="meta-grid">
          <div>
            <dt>From</dt>
            <dd>{detail.sender}</dd>
          </div>
          <div>
            <dt>Thread ID</dt>
            <dd className="meta-copy">
              <code>{detail.thread_id}</code>
              <CopyButton value={detail.thread_id} />
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{formatDate(detail.created_at)}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{formatDate(detail.updated_at)}</dd>
          </div>
        </dl>
      </Card>

      {isAdmin && workflow.error && <Banner tone="danger" title="Failed to load workflow">{workflow.error}</Banner>}

      {isAdmin && wf && wf.paused_at.length > 0 && (
        <Banner tone="warning" title="Waiting for a human decision">
          Execution is paused at <code>{wf.paused_at.join(', ')}</code>.
        </Banner>
      )}
      {isAdmin && finished && <Banner tone="success" title="Workflow finished">All nodes have completed for this thread.</Banner>}
      {isAdmin && wf && !wf.has_checkpoints && (
        <Banner tone="info" title="No checkpoints">No checkpoints were found for this thread in the checkpointer.</Banner>
      )}

      {isAdmin && detail.status === 'PENDING_APPROVAL' && (
        <ApprovalPanel threadId={threadId} interrupts={wf?.interrupts ?? []} onDone={refreshAll} />
      )}

      {!isAdmin && detail.status === 'PENDING_APPROVAL' && (
        <Banner tone="info" title="Awaiting admin approval">An administrator will review the generated reply before it is sent.</Banner>
      )}

      <div className={isAdmin ? 'thread-grid' : 'thread-grid thread-grid-single'}>
        {isAdmin && (
        <div className="thread-col">
          {graph ? (
            <WorkflowGraph graph={graph} workflow={wf} />
          ) : (
            <Card title="Workflow graph">
              <div className="page-loading">
                <Spinner /> <span>Loading graph…</span>
              </div>
            </Card>
          )}
          {wf && (
            <Card title="Current state" subtitle="Latest values stored by the checkpointer">
              <pre className="code-block">{JSON.stringify(wf.values, null, 2)}</pre>
            </Card>
          )}
        </div>
        )}
        <div className="thread-col">
          <Card
            title="Generated reply"
            subtitle={detail.reply_content ? 'Sent by the agent' : undefined}
            actions={detail.reply_content ? <CopyButton value={detail.reply_content} /> : undefined}
          >
            {detail.reply_content ? (
              <pre className="reply">{detail.reply_content}</pre>
            ) : (
              <EmptyState icon={<PenLine size={26} strokeWidth={1.8} />} title="No reply yet" description="A reply appears here once the agent generates one." />
            )}
          </Card>
          {!isAdmin ? null : wf ? (
            <HistoryTimeline history={wf.history} />
          ) : (
            <Card title="Checkpoint history">
              <div className="page-loading">
                <Spinner /> <span>Loading history…</span>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
