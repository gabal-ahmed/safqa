import { useContext } from 'react'
import { StompContext } from './stompContext'
import type { StompContextValue } from './stompContext'

export function useStomp(): StompContextValue {
  const context = useContext(StompContext)
  if (!context) throw new Error('useStomp must be used inside StompProvider')
  return context
}
