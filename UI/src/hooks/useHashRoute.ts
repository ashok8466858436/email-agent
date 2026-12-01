import { useCallback, useSyncExternalStore } from 'react'
import type { EmailStatus } from '../types'

export type Route =
  | { name: 'dashboard' }
  | { name: 'emails'; status?: EmailStatus }
  | { name: 'thread'; threadId: string }
  | { name: 'team' }

function parse(hash: string): Route {
  const thread = hash.match(/^#\/threads\/([^/?#]+)/)
  if (thread) return { name: 'thread', threadId: decodeURIComponent(thread[1]) }
  if (hash.startsWith('#/team')) return { name: 'team' }
  if (hash.startsWith('#/emails')) {
    const status = new URLSearchParams(hash.split('?')[1] ?? '').get('status')
    return status ? { name: 'emails', status: status as EmailStatus } : { name: 'emails' }
  }
  return { name: 'dashboard' }
}

function toHash(route: Route): string {
  switch (route.name) {
    case 'thread':
      return `/threads/${encodeURIComponent(route.threadId)}`
    case 'team':
      return '/team'
    case 'emails':
      return route.status ? `/emails?status=${route.status}` : '/emails'
    default:
      return '/'
  }
}

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const getHash = () => window.location.hash

/** Minimal hash router: `#/` dashboard, `#/emails[?status=X]` console, `#/threads/{id}` thread detail. */
export function useHashRoute() {
  const hash = useSyncExternalStore(subscribe, getHash, getHash)
  const navigate = useCallback((route: Route) => {
    window.location.hash = toHash(route)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  return { route: parse(hash), navigate }
}
