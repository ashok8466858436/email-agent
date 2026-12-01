import { createContext, useContext } from 'react'
import type { EmailStats } from './useEmailStats'

interface StatsContextValue {
  stats: EmailStats | null
  reload: () => void
}

export const StatsContext = createContext<StatsContextValue>({ stats: null, reload: () => undefined })

/** Shared email stats loaded once by App; call `reload` after actions that change counts. */
export const useStats = () => useContext(StatsContext)
