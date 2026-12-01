import { useCallback, useState } from 'react'
import { useRefreshSignal } from './refreshContext'

/** A counter that increments on `refresh` and on the global refresh signal (no auto-polling). */
export function useTicker() {
  const signal = useRefreshSignal()
  const [count, setTick] = useState(0)
  const tick = count + signal
  const refresh = useCallback(() => setTick((t) => t + 1), [])
  return { tick, refresh }
}
