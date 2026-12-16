import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api } from '@/lib/api'
import type { ApiStatus, NetworkStatus } from '@/lib/qms-types'

export interface SystemEvent {
  id: number
  at: number
  level: 'info' | 'warn' | 'error'
  message: string
}

interface LatencySample {
  at: number
  ms: number
}

interface NetworkCtx {
  status: NetworkStatus | null
  loading: boolean
  /** Set when the VeriQ API itself cannot be reached (distinct from the QMS RPC being down). */
  apiError: string | null
  latencyHistory: LatencySample[]
  events: SystemEvent[]
  apiStatus: ApiStatus | null
  refresh: () => Promise<void>
  unread: number
  markRead: () => void
}

const Ctx = createContext<NetworkCtx | null>(null)
const POLL_MS = 15_000

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<NetworkStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState<string | null>(null)
  const [latencyHistory, setLatencyHistory] = useState<LatencySample[]>([])
  const [events, setEvents] = useState<SystemEvent[]>([])
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null)
  const [unread, setUnread] = useState(0)
  const prevOk = useRef<boolean | null>(null)
  const seq = useRef(0)

  const pushEvent = useCallback((level: SystemEvent['level'], message: string) => {
    setEvents((e) => [{ id: ++seq.current, at: Date.now(), level, message }, ...e].slice(0, 25))
    setUnread((u) => u + 1)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const s = await api.network()
      setApiError(null)
      setStatus(s)
      if (s.ok && s.latencyMs !== undefined) {
        setLatencyHistory((h) => [...h, { at: Date.now(), ms: s.latencyMs as number }].slice(-40))
      }
      if (prevOk.current !== s.ok) {
        if (s.ok) pushEvent('info', `Connected to QMS Testnet at block ${s.latestBlock}.`)
        else pushEvent('error', s.error ?? 'QMS RPC is unreachable.')
        if (s.ok && s.chainIdMatches === false) pushEvent('warn', `RPC reports chain ID ${s.chainId}, expected ${s.expectedChainId}.`)
        prevOk.current = s.ok
      }
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Cannot reach the VeriQ API.')
      if (prevOk.current !== false) {
        pushEvent('error', 'Cannot reach the VeriQ API server.')
        prevOk.current = false
      }
    } finally {
      setLoading(false)
    }
  }, [pushEvent])

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0)
    const second = setTimeout(() => void refresh(), 4_000)
    const id = setInterval(() => void refresh(), POLL_MS)
    return () => {
      clearTimeout(first)
      clearTimeout(second)
      clearInterval(id)
    }
  }, [refresh])

  useEffect(() => {
    api.status().then(setApiStatus).catch(() => setApiStatus(null))
  }, [])

  const value = useMemo<NetworkCtx>(
    () => ({ status, loading, apiError, latencyHistory, events, apiStatus, refresh, unread, markRead: () => setUnread(0) }),
    [status, loading, apiError, latencyHistory, events, apiStatus, refresh, unread],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useNetwork(): NetworkCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useNetwork must be used inside NetworkProvider')
  return v
}
