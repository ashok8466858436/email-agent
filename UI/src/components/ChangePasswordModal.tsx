import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../api'
import { Banner, Button, Field, Input, Modal } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  onChanged: () => void
}

export function ChangePasswordModal({ open, onClose, onChanged }: Props) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const reset = () => {
    setCurrent('')
    setNext('')
    setConfirm('')
    setError(null)
    setDone(false)
  }

  const close = () => {
    reset()
    onClose()
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (next !== confirm) return setError('New passwords do not match')
    if (next === current) return setError('New password must differ from the current one')
    setSubmitting(true)
    try {
      await api.changePassword({ current_password: current, new_password: next })
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} title="Change password" onClose={done ? () => { reset(); onChanged() } : close}>
      {done ? (
        <div className="team-modal-form">
          <Banner tone="success" title="Password changed">
            For security, you have been signed out of all sessions. Please sign in again with your new password.
          </Banner>
          <div className="team-modal-actions">
            <Button onClick={() => { reset(); onChanged() }}>Sign in again</Button>
          </div>
        </div>
      ) : (
        <form className="team-modal-form" onSubmit={onSubmit}>
          {error && <Banner tone="danger" title="Could not change password">{error}</Banner>}
          <Field label="Current password">
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} maxLength={72} required autoFocus />
          </Field>
          <Field label="New password" hint="6–72 characters">
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={6} maxLength={72} required />
          </Field>
          <Field label="Confirm new password">
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={6} maxLength={72} required />
          </Field>
          <div className="team-modal-actions">
            <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" loading={submitting}>Update password</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
