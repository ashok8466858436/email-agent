import { createContext, useContext } from 'react'

/** A counter bumped by the global Refresh button; data hooks reload whenever it changes. */
export const RefreshContext = createContext(0)

export const useRefreshSignal = () => useContext(RefreshContext)
