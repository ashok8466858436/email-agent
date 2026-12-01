import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import { Banner, Button, Field, Input, Textarea } from './ui'

interface Props {
  onCreated: (threadId: string) => void
  onCancel: () => void
}

const SAMPLES = {
  complaint: {
    sender: 'rahul@example.com',
    subject: 'Order arrived damaged',
    body: 'Hi,\nMy order #4521 arrived with a cracked screen. This is the second time. I want a replacement or a refund.\nRahul',
  },
  promotional: {
    sender: 'priya@example.com',
    subject: 'Save 40% on our business software this week',
    body: 'Hello,\nUpgrade your business toolkit with our limited-time offer. Get 40% off an annual subscription when you purchase before Friday.\nTo unsubscribe, visit https://example.com/unsubscribe.',
  },
  wish: {
    sender: 'anita@example.com',
    subject: 'Happy anniversary to the team!',
    body: 'Congratulations on 10 years! Wishing you all continued success.\nAnita',
  },
}

export function NewEmailForm({ onCreated, onCancel }: Props) {
  const [sender, setSender] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fillSample = (key: keyof typeof SAMPLES) => {
    const sample = SAMPLES[key]
    setSender(sample.sender)
    setSubject(sample.subject)
    setBody(sample.body)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const { thread_id } = await api.newThreadId()
      await api.sendEmail({ thread_id, sender, subject, body })
      onCreated(thread_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="sample-row">
        <span className="muted small">Quick fill</span>
        {(Object.keys(SAMPLES) as (keyof typeof SAMPLES)[]).map((key) => (
          <button type="button" className="chip" key={key} onClick={() => fillSample(key)}>
            {key}
          </button>
        ))}
      </div>
      <Field label="Sender">
        <Input type="email" required value={sender} onChange={(e) => setSender(e.target.value)} placeholder="customer@example.com" />
      </Field>
      <Field label="Subject">
        <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What is this email about?" />
      </Field>
      <Field label="Body" hint={<>A thread ID comes from <code>GET /emails/thread-id</code>, then the email goes to <code>POST /emails/sent</code>.</>}>
        <Textarea required rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      {error && <Banner tone="danger">{error}</Banner>}
      <div className="actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {submitting ? 'Running workflow…' : 'Send email'}
        </Button>
      </div>
    </form>
  )
}
