import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { isAddressLike, isHashLike } from '@/lib/api'
import { useChat } from './ChatContext'

export type ViewId = 'overview' | 'assistant' | 'network' | 'ecosystem' | 'wallet' | 'transactions' | 'developers'

interface AppCtx {
  view: ViewId
  setView: (v: ViewId) => void
  /** Open the assistant and send a question. */
  ask: (q: string) => void
  /** Route free text from the command bar to the right module. */
  command: (input: string) => void
  /** Pending lookup value handed to Wallet / Transactions views. */
  lookup: { kind: 'wallet' | 'tx'; value: string; nonce: number } | null
}

const Ctx = createContext<AppCtx | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<ViewId>('overview')
  const [lookup, setLookup] = useState<AppCtx['lookup']>(null)
  const { send } = useChat()

  const ask = useCallback(
    (q: string) => {
      setView('assistant')
      void send(q)
    },
    [send],
  )

  const command = useCallback(
    (input: string) => {
      const v = input.trim()
      if (!v) return
      if (isAddressLike(v)) {
        setLookup({ kind: 'wallet', value: v, nonce: Date.now() })
        setView('wallet')
      } else if (isHashLike(v)) {
        setLookup({ kind: 'tx', value: v, nonce: Date.now() })
        setView('transactions')
      } else ask(v)
    },
    [ask],
  )

  const value = useMemo(() => ({ view, setView, ask, command, lookup }), [view, ask, command, lookup])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp(): AppCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}
