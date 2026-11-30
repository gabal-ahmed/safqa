import { createContext } from 'react'

export type Listener = (body: string) => void

export type StompContextValue = {
  connected: boolean
  /** Returns an unsubscribe function. Safe to call before the socket connects. */
  subscribe: <T>(destination: string, handler: (payload: T) => void) => () => void
}

export const StompContext = createContext<StompContextValue | null>(null)
