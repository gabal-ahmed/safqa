import { Client } from '@stomp/stompjs'
import type { StompSubscription } from '@stomp/stompjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/useAuth'
import { StompContext } from './stompContext'
import type { Listener, StompContextValue } from './stompContext'

const apiBase = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1'
// The backend registers a native WebSocket on /ws; SockJS is not required.
const wsUrl = (import.meta.env.VITE_WS_URL ?? `${new URL(apiBase).origin}/ws`).replace(/^http/, 'ws')

export function StompProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth()
  const [connected, setConnected] = useState(false)
  const clientRef = useRef<Client | null>(null)
  const listenersRef = useRef(new Map<string, Set<Listener>>())
  const activeRef = useRef(new Map<string, StompSubscription>())
  const wantedRef = useRef(false)

  const activate = useCallback((destination: string) => {
    const client = clientRef.current
    if (!client?.connected || activeRef.current.has(destination)) return

    const subscription = client.subscribe(destination, (message) => {
      listenersRef.current.get(destination)?.forEach((listener) => listener(message.body))
    })
    activeRef.current.set(destination, subscription)
  }, [])

  const start = useCallback(() => {
    if (clientRef.current) return

    const client = new Client({
      webSocketFactory: () => new WebSocket(wsUrl),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      reconnectDelay: 5000,
      onConnect: () => {
        if (clientRef.current !== client) return
        setConnected(true)
        listenersRef.current.forEach((_, destination) => activate(destination))
      },
      onDisconnect: () => {
        if (clientRef.current === client) setConnected(false)
      },
      onWebSocketClose: () => {
        if (clientRef.current === client) setConnected(false)
      },
      onStompError: () => {
        if (clientRef.current === client) setConnected(false)
      },
    })

    clientRef.current = client
    client.activate()
  }, [activate, token])

  // Reconnect with fresh auth headers on login/logout, but only if something
  // has actually asked for a live connection (avoids noise on public pages).
  useEffect(() => {
    if (!wantedRef.current) return

    activeRef.current.clear()
    clientRef.current?.deactivate()
    clientRef.current = null
    setConnected(false)
    start()
  }, [start])

  useEffect(() => {
    const active = activeRef.current
    return () => {
      active.clear()
      clientRef.current?.deactivate()
      clientRef.current = null
    }
  }, [])

  const subscribe = useCallback(
    <T,>(destination: string, handler: (payload: T) => void) => {
      let listeners = listenersRef.current.get(destination)
      if (!listeners) {
        listeners = new Set()
        listenersRef.current.set(destination, listeners)
      }

      const listener: Listener = (body) => {
        if (!body) return
        try {
          handler(JSON.parse(body) as T)
        } catch {
          // Some destinations send plain text; hand it over unchanged.
          handler(body as T)
        }
      }
      listeners.add(listener)
      wantedRef.current = true
      start()
      activate(destination)

      return () => {
        listeners?.delete(listener)
        if (listeners?.size === 0) {
          listenersRef.current.delete(destination)
          activeRef.current.get(destination)?.unsubscribe()
          activeRef.current.delete(destination)
        }
      }
    },
    [activate, start],
  )

  const value = useMemo<StompContextValue>(() => ({ connected, subscribe }), [connected, subscribe])

  return <StompContext.Provider value={value}>{children}</StompContext.Provider>
}
