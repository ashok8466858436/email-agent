import { useCallback, useEffect, useState } from 'react'
import { useRefreshSignal } from './refreshContext'

export interface PollingResult<T> {
  data: T | null
  error: string | null
  loading: boolean
  refresh: () => void
}

interface Snapshot<T> {
  load: (() => Promise<T>) | null
  tick: number
  data: T | null
  error: string | null
}

/** Runs `load` on mount and whenever refresh is triggered. Pass a stable (memoized) loader. */
export function usePolling<T>(load: (() => Promise<T>) | null): PollingResult<T> {
  const signal = useRefreshSignal()
  const [count, setTick] = useState(0)
  const tick = count + signal
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({ load: null, tick: -1, data: null, error: null })

  useEffect(() => {
    if (!load) return
    let cancelled = false
    load()
      .then((value) => {
        if (!cancelled) setSnapshot({ load, tick, data: value, error: null })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : String(err)
        setSnapshot((prev) => ({ load, tick, data: prev.load === load ? prev.data : null, error: message }))
      })
    return () => {
      cancelled = true
    }
  }, [load, tick])

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  const current = snapshot.load === load
  return {
    data: current ? snapshot.data : null,
    error: current ? snapshot.error : null,
    loading: Boolean(load) && (!current || snapshot.tick !== tick),
    refresh,
  }
}
