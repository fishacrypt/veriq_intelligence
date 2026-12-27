import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiUrl } from '@/lib/api'
import type { ChatEvent } from '@/lib/qms-types'

export interface ToolCall {
  id: string
  name: string
  input: unknown
  state: 'running' | 'done' | 'error'
  output?: unknown
  error?: string
}

export interface ChatAttachment { name: string; mediaType: string; size: number; data: string }

export type Part = { kind: 'text'; text: string } | { kind: 'tool'; call: ToolCall }

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  attachments?: ChatAttachment[]
  parts: Part[]
  pending?: boolean
  error?: string
}

export interface QueryRecord {
  q: string
  at: number
  tools: string[]
}

interface ChatCtx {
  messages: ChatMessage[]
  busy: boolean
  mode: 'gemini' | 'direct' | 'rpc' | null
  queries: QueryRecord[]
  send: (text: string, attachments?: ChatAttachment[]) => Promise<void>
  stop: () => void
  clear: () => void
}

const Ctx = createContext<ChatCtx | null>(null)
const STORE_KEY = 'veriq.queries.v1'

function loadQueries(): QueryRecord[] {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    return raw ? (JSON.parse(raw) as QueryRecord[]).slice(0, 20) : []
  } catch {
    return []
  }
}

let counter = 0
const uid = () => `m${Date.now().toString(36)}${++counter}`

export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<'gemini' | 'direct' | 'rpc' | null>(null)
  const [queries, setQueries] = useState<QueryRecord[]>(loadQueries)
  const abortRef = useRef<AbortController | null>(null)
  const messagesRef = useRef<ChatMessage[]>([])
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const patchAssistant = useCallback((id: string, fn: (m: ChatMessage) => ChatMessage) => {
    setMessages((all) => all.map((m) => (m.id === id ? fn(m) : m)))
  }, [])

  const send = useCallback(
    async (raw: string, attachments: ChatAttachment[] = []) => {
      const text = raw.trim()
      if ((!text && attachments.length === 0) || busy) return
      const prior = messagesRef.current.filter((m) => !m.error)
      const latestAttachmentId = [...prior].reverse().find((m) => m.role === 'user' && m.attachments?.length)?.id
      const history = prior
        .filter((m) => m.text.trim() || m.attachments?.length)
        .map((m) => ({ role: m.role, content: m.text, ...(attachments.length === 0 && m.id === latestAttachmentId && m.attachments?.length ? { attachments: m.attachments } : {}) }))
        .slice(-20)
      const userMsg: ChatMessage = { id: uid(), role: 'user', text, attachments, parts: [] }
      const aId = uid()
      setMessages((all) => [...all, userMsg, { id: aId, role: 'assistant', text: '', parts: [], pending: true }])
      setBusy(true)
      const ctrl = new AbortController()
      abortRef.current = ctrl
      const usedTools: string[] = []

      const apply = (e: ChatEvent) => {
        switch (e.type) {
          case 'meta':
            setMode(e.mode)
            break
          case 'text':
            patchAssistant(aId, (m) => {
              const parts = [...m.parts]
              const last = parts[parts.length - 1]
              if (last?.kind === 'text') parts[parts.length - 1] = { kind: 'text', text: last.text + e.text }
              else parts.push({ kind: 'text', text: e.text })
              return { ...m, text: m.text + e.text, parts }
            })
            break
          case 'tool-call':
            usedTools.push(e.name)
            patchAssistant(aId, (m) => ({ ...m, parts: [...m.parts, { kind: 'tool', call: { id: e.id, name: e.name, input: e.input, state: 'running' } }] }))
            break
          case 'tool-result':
          case 'tool-error':
            patchAssistant(aId, (m) => ({
              ...m,
              parts: m.parts.map((p) =>
                p.kind === 'tool' && p.call.id === e.id
                  ? { kind: 'tool', call: e.type === 'tool-result' ? { ...p.call, state: 'done', output: e.output } : { ...p.call, state: 'error', error: e.error } }
                  : p,
              ),
            }))
            break
          case 'error':
            patchAssistant(aId, (m) => ({ ...m, error: e.message }))
            break
          default:
            break
        }
      }

      try {
        const res = await fetch(apiUrl('/chat'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ messages: [...history, { role: 'user', content: text, ...(attachments.length ? { attachments } : {}) }] }),
          signal: ctrl.signal,
        })
        if (!res.ok) {
          let detail = ''
          try {
            const payload = await res.json() as { error?: string }
            detail = payload.error ? ` ${payload.error}` : ''
          } catch {
            /* non-JSON proxy error */
          }
          throw new Error(`VeriQ API responded ${res.status}.${detail}`)
        }
        if (!res.body) throw new Error('VeriQ API returned an empty response stream.')
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i: number
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim()
            buf = buf.slice(i + 1)
            if (line) apply(JSON.parse(line) as ChatEvent)
          }
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          patchAssistant(aId, (m) => ({ ...m, error: m.error ?? (e instanceof Error ? e.message : 'Request failed.') }))
        }
      } finally {
        patchAssistant(aId, (m) => ({
          ...m,
          pending: false,
          error: m.error ?? (!m.text.trim() && !m.parts.some((p) => p.kind === 'tool') && !ctrl.signal.aborted ? 'The model returned no answer. Please try again.' : undefined),
        }))
        setBusy(false)
        abortRef.current = null
        setQueries((q) => {
          const next = [{ q: text || `Attachment: ${attachments.map((a) => a.name).join(', ')}`, at: Date.now(), tools: Array.from(new Set(usedTools)) }, ...q].slice(0, 20)
          try {
            localStorage.setItem(STORE_KEY, JSON.stringify(next))
          } catch {
            /* storage unavailable */
          }
          return next
        })
      }
    },
    [busy, patchAssistant],
  )

  const value = useMemo<ChatCtx>(
    () => ({
      messages,
      busy,
      mode,
      queries,
      send,
      stop: () => abortRef.current?.abort(),
      clear: () => !busy && setMessages([]),
    }),
    [messages, busy, mode, queries, send],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useChat(): ChatCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useChat must be used inside ChatProvider')
  return v
}
