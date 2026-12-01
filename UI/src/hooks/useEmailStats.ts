import { useEffect, useState } from 'react'
import { api } from '../api'
import type { EmailStatus, EmailType } from '../types'

export const STATUSES: EmailStatus[] = ['RECEIVED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'REPLIED', 'IGNORED']
export const TYPES: EmailType[] = ['COMPLAINT', 'PROMOTIONAL', 'WISH', 'OTHER']

export interface EmailStats {
  total: number
  byStatus: Record<EmailStatus, number>
  byType: Record<EmailType, number>
}

/** Aggregated thread counts per status and type, fetched in one request whenever `tick` changes. */
export function useEmailStats(tick: number): EmailStats | null {
  const [stats, setStats] = useState<EmailStats | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .getEmailStats()
      .then((r) => {
        if (cancelled) return
        setStats({ total: r.total, byStatus: r.by_status, byType: r.by_type })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [tick])

  return stats
}
