import { useState } from 'react'
import { ArrowRight, ArrowUpRight, Sparkles, Square } from 'lucide-react'
import { useApp } from '@/state/AppContext'
import { useChat } from '@/state/ChatContext'
import { ECOSYSTEM } from '@/lib/qms-knowledge'
import { timeAgo } from '@/lib/format'
import { toolLabel } from './ToolCard'
import { useTick } from './NetworkCards'
import { cn } from '@/lib/cn'

export const SUGGESTIONS = ['Is QMS Testnet healthy right now?', 'What is the latest block?', 'How do I get test QMS?', 'What can VeriQ do?']

export function EcosystemCard({ className }: { className?: string }) {
  const { setView } = useApp()
  return (
    <section className={cn('glass p-5', className)} aria-label="Ecosystem overview">
      <h3 className="font-display text-[19px] font-medium">Ecosystem overview</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">
        {ECOSYSTEM.projects.length === 0
          ? 'No ecosystem projects are registered yet. Developer resources are available below.'
          : `${ECOSYSTEM.projects.length} registered projects.`}
      </p>
      <ul className="mt-3 space-y-1.5">
        {ECOSYSTEM.resources.slice(0, 2).map((r) => (
          <li key={r.label}>
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-xl bg-white/[0.06] px-3 py-2 text-sm text-neutral-200 transition hover:bg-white/[0.12]">
              {r.label}
              <ArrowUpRight size={14} className="text-mute" />
            </a>
          </li>
        ))}
      </ul>
      <button onClick={() => setView('ecosystem')} className="mt-3 inline-flex items-center gap-1 text-sm text-mint hover:underline">
        Explore ecosystem <ArrowRight size={14} />
      </button>
    </section>
  )
}

export function IntelligenceCard({ className }: { className?: string }) {
  const { queries } = useChat()
  const { ask } = useApp()
  useTick(30_000)
  return (
    <section className={cn('glass p-5', className)} aria-label="Intelligence activity">
      <h3 className="font-display text-[19px] font-medium">Intelligence activity</h3>
      {queries.length === 0 ? (
        <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">No queries yet. Ask VeriQ about the network, a wallet or a transaction and it will appear here.</p>
      ) : (
        <ul className="mt-2.5 space-y-1.5">
          {queries.slice(0, 3).map((q) => (
            <li key={q.at}>
              <button onClick={() => ask(q.q)} className="w-full rounded-xl bg-white/[0.06] px-3 py-2 text-left transition hover:bg-white/[0.12]">
                <span className="block truncate text-sm text-neutral-200">{q.q}</span>
                <span className="mt-0.5 block truncate text-xs text-mute">
                  {timeAgo(q.at)}
                  {q.tools.length > 0 && ` · ${q.tools.map(toolLabel).join(', ')}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The prominent VeriQ interaction area (reference "AI Advice" slot). */
export function AskBar({ className }: { className?: string }) {
  const { ask, setView } = useApp()
  const { busy, stop } = useChat()
  const [text, setText] = useState('')
  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => ask(s)} className="rounded-full bg-white/[0.07] px-3.5 py-2 text-xs text-neutral-300 transition hover:bg-white/[0.13] hover:text-white">
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-3 rounded-[22px] bg-white/[0.07] p-2 pr-3 ring-1 ring-white/[0.06] focus-within:ring-mint/40"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return setView('assistant')
          ask(text)
          setText('')
        }}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-mint text-black">
          <Sparkles size={20} />
        </span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask VeriQ about QMS…"
          aria-label="Ask VeriQ"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-mute"
        />
        {busy ? (
          <button type="button" onClick={stop} aria-label="Stop" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white">
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button type="submit" aria-label="Send" className="flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm text-white transition hover:bg-white/20">
            Ask <ArrowRight size={14} />
          </button>
        )}
      </form>
    </div>
  )
}
