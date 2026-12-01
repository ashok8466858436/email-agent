import { useState } from 'react'
import { api } from '../api'
import type { ApprovalDecision, WorkflowInterrupt } from '../types'
import { Banner, Button, Card, Field, Input, Textarea } from './ui'

interface Props {
  threadId: string
  interrupts: WorkflowInterrupt[]
  onDone: () => void
}

export function ApprovalPanel({ threadId, interrupts, onDone }: Props) {
  const [approvedBy, setApprovedBy] = useState('')
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState<ApprovalDecision | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (decision: ApprovalDecision) => {
    if (!approvedBy.trim()) {
      setError('Enter your name before deciding.')
      return
    }
    setSubmitting(decision)
    setError(null)
    try {
      await api.approve(threadId, {
        approved_by: approvedBy.trim(),
        decision,
        comment: comment.trim() || null,
      })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <Card
      className="approval-card"
      title="Human approval required"
      subtitle={
        <>
          Paused by <code>interrupt()</code> in <code>human_approval</code>. Your decision resumes the graph with{' '}
          <code>Command(resume=…)</code>.
        </>
      }
    >
      {interrupts.length > 0 && (
        <details className="details">
          <summary>Interrupt payload</summary>
          <pre className="code-block">{JSON.stringify(interrupts.map((i) => i.value), null, 2)}</pre>
        </details>
      )}
      <div className="form-grid">
        <Field label="Approved by">
          <Input value={approvedBy} onChange={(e) => setApprovedBy(e.target.value)} placeholder="manager@example.com" />
        </Field>
        <Field label="Comment (optional)">
          <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add context for the decision" />
        </Field>
      </div>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="actions">
        <Button variant="danger" loading={submitting === 'REJECTED'} disabled={submitting !== null} onClick={() => submit('REJECTED')}>
          Reject
        </Button>
        <Button variant="success" loading={submitting === 'APPROVED'} disabled={submitting !== null} onClick={() => submit('APPROVED')}>
          Approve
        </Button>
      </div>
    </Card>
  )
}
