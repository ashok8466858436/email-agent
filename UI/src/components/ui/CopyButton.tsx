import { useState } from 'react'
import type { MouseEvent } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async (e: MouseEvent) => {
    e.stopPropagation()
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }
  return (
    <button type="button" className="copy-btn" onClick={copy} title={label}>
      {copied ? <Check size={13} strokeWidth={2.6} /> : <Copy size={13} />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  )
}
