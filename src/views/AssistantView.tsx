import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Loader2, Square, Trash2, TriangleAlert } from 'lucide-react'
import { useChat, type ChatMessage } from '@/state/ChatContext'
import { useNetwork } from '@/state/NetworkContext'
import { RichText } from '@/components/RichText'
import { ToolCard } from '@/components/ToolCard'
import { LogoMark } from '@/components/Logo'
import { SUGGESTIONS } from '@/components/OverviewParts'

function Bubble({ m }: { m: ChatMessage }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end animate-fadeUp">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-[22px] rounded-br-md bg-white/[0.1] px-4 py-3 text-[15px] text-white">{m.text}</p>
      </div>
    )
  }
  return (
    <div className="flex gap-3 animate-fadeUp">
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
        <LogoMark size={18} />
      </span>
      <div className="min-w-0 flex-1">
        {m.parts.map((p, i) => (p.kind === 'tool' ? <ToolCard key={p.call.id} call={p.call} /> : <RichText key={i} text={p.text} />))}
        {m.pending && m.parts.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Loader2 size={14} className="animate-spin" /> Thinking…
          </p>
        )}
        {m.pending && m.parts.length > 0 && m.parts[m.parts.length - 1].kind === 'tool' && m.parts.every((p) => p.kind !== 'tool' || p.call.state !== 'running') && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Loader2 size={14} className="animate-spin" /> Writing answer…
          </p>
        )}
        {m.error && (
          <div className="mt-2 flex items-start gap-2.5 rounded-2xl bg-red-500/10 px-3.5 py-3 text-sm text-red-200 ring-1 ring-red-400/20" role="alert">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <span>{m.error}</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function AssistantView() {
  const { messages, busy, send, stop, clear, mode } = useChat()
  const { apiStatus } = useNetwork()
  const [text, setText] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const submit = () => {
    if (!text.trim() || busy) return
    void send(text)
    setText('')
  }
  const direct = mode === 'direct' || (mode === null && apiStatus !== null && !apiStatus.geminiConfigured)
  const rpcMode = mode === 'rpc'

  return (
    <div className="card flex h-[calc(100dvh-290px)] min-h-[440px] flex-col overflow-hidden md:h-[calc(100dvh-246px)] lg:h-[calc(100dvh-210px)] lg:min-h-[520px]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <h2 className="font-display text-[22px] font-medium">VeriQ Assistant</h2>
          <p className="text-xs text-mute">Read-only. Live answers come from QMS Testnet RPC tools.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={direct ? 'chip bg-amber-400/15 text-amber-200' : 'chip-mint'}>{rpcMode ? 'Live RPC' : direct ? 'Direct mode' : (apiStatus?.model ?? 'Gemini')}</span>
          <button onClick={clear} disabled={busy || messages.length === 0} aria-label="Clear conversation" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-mute transition hover:text-white disabled:opacity-40">
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {direct && (
        <p className="border-b border-line bg-amber-400/[0.06] px-6 py-2 text-xs text-amber-200/90">
          Gemini is not configured on the server (GOOGLE_GENERATIVE_AI_API_KEY). VeriQ answers common questions directly from live RPC data.
        </p>
      )}

      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-8">
        {messages.length === 0 ? (
          <div className="m-auto flex max-w-md flex-col items-center py-2 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.07]">
              <LogoMark size={30} />
            </span>
            <h3 className="mt-4 font-display text-2xl font-medium">Intelligence you can verify.</h3>
            <p className="mt-2 text-sm text-mute">Ask about the QMS network, paste a public address, or a transaction hash.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => void send(s)} className="rounded-full bg-white/[0.07] px-3.5 py-2 text-xs text-neutral-300 transition hover:bg-white/[0.13] hover:text-white">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => <Bubble key={m.id} m={m} />)
        )}
        <div ref={endRef} />
      </div>

      <form
        className="m-4 flex items-end gap-2 rounded-[22px] bg-white/[0.07] p-2 ring-1 ring-white/[0.06] focus-within:ring-mint/40"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder="Ask VeriQ…"
          aria-label="Message VeriQ"
          className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-3 text-[15px] text-white outline-none placeholder:text-mute"
        />
        {busy ? (
          <button type="button" onClick={stop} aria-label="Stop generating" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/10 text-white">
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button type="submit" disabled={!text.trim()} aria-label="Send message" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-mint text-black transition disabled:opacity-40">
            <ArrowUp size={18} />
          </button>
        )}
      </form>
    </div>
  )
}
