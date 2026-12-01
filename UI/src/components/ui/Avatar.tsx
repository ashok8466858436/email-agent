import { Mail } from 'lucide-react'

const PALETTE = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6', '#f43f5e']

function colorFor(text: string) {
  let hash = 0
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export function Avatar({ email, size = 36 }: { email: string; size?: number }) {
  const color = colorFor(email)
  return (
    <span
      className="avatar"
      title={email}
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${color}, ${color}cc)` }}
    >
      <Mail size={Math.round(size * 0.48)} strokeWidth={2} aria-hidden="true" />
    </span>
  )
}
