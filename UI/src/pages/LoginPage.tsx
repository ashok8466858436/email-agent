import { useState, type FormEvent } from 'react'
import { Crown, Lock, LogIn, Mail, ShieldCheck, Sparkles, User } from 'lucide-react'
import { useAuth } from '../auth/authContext'
import { Banner, Button, Field, Input } from '../components/ui'

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'superadmin@example.com', password: 'SuperAdmin@123', icon: Crown },
  { label: 'Admin', email: 'admin@example.com', password: 'Admin@123', icon: ShieldCheck },
  { label: 'User', email: 'user@example.com', password: 'User@123', icon: User },
]

// Demo account picker is shown only when VITE_APP_ENV=local (defaults to local under `npm run dev`).
const IS_LOCAL = (import.meta.env.VITE_APP_ENV ?? (import.meta.env.DEV ? 'local' : '')) === 'local'

export function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login({ email: email.trim(), password })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-shell">
      <div className="app-backdrop" aria-hidden="true" />
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-brand">
          <span className="brand-mark"><Sparkles size={22} strokeWidth={2.2} /></span>
          <div>
            <h1>Mail<span className="brand-accent">ora</span></h1>
            <p>Sign in to continue</p>
          </div>
        </div>
        {error && <Banner tone="danger" title="Sign-in failed">{error}</Banner>}
        {IS_LOCAL && <div className="login-quick">
          <span className="login-quick-label">Quick sign-in</span>
          <div className="login-quick-options">
            {DEMO_ACCOUNTS.map(({ label, email: demoEmail, password: demoPassword, icon: Icon }) => (
              <button
                key={demoEmail}
                type="button"
                className={`login-quick-chip${email === demoEmail ? ' is-active' : ''}`}
                onClick={() => { setEmail(demoEmail); setPassword(demoPassword); setError(null) }}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </div>}
        <Field label="Email address">
          <div className="login-input">
            <Mail size={16} />
            <Input type="email" autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" required />
          </div>
        </Field>
        <Field label="Password">
          <div className="login-input">
            <Lock size={16} />
            <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" required />
          </div>
        </Field>
        <Button type="submit" size="lg" icon={<LogIn size={16} />} loading={submitting} disabled={!email || !password}>
          Sign in
        </Button>
      </form>
    </div>
  )
}
