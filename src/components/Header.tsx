import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Bell, Search, Settings, ShieldCheck, ArrowUpRight } from 'lucide-react'
import { Logo } from './Logo'
import { useApp } from '@/state/AppContext'
import { useNetwork } from '@/state/NetworkContext'
import { QMS_TESTNET } from '@/lib/qms-network'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/cn'

function Popover({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      ref={ref}
      className={cn('fixed inset-x-3 top-[88px] z-50 animate-fadeUp sm:absolute sm:inset-x-auto sm:right-0 sm:top-[52px] sm:w-[320px] rounded-3xl border border-white/10 bg-[#202022]/95 p-4 shadow-2xl backdrop-blur-xl', className)}
    >
      {children}
    </div>
  )
}

export function Header() {
  const { events, unread, markRead, apiStatus, status, apiError } = useNetwork()
  const [panel, setPanel] = useState<'settings' | 'bell' | 'profile' | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggle = (p: 'settings' | 'bell' | 'profile') => {
    setPanel((cur) => (cur === p ? null : p))
    if (p === 'bell') markRead()
  }
  const online = status?.ok && !apiError

  return (
    <>
    <header className="relative z-30 flex items-center justify-between gap-3 rounded-[28px] bg-white/[0.045] px-4 py-2.5 sm:px-6">
      <Logo />
      <div className="flex items-center gap-2 sm:gap-2.5">
        <CommandForm className="hidden w-[300px] lg:w-[340px] md:flex" inputRef={inputRef} />

        <div className="relative">
          <button className="pill-btn" aria-label="Settings" onClick={() => toggle('settings')}>
            <Settings size={18} />
          </button>
          <Popover open={panel === 'settings'} onClose={() => setPanel(null)}>
            <p className="font-display text-base font-medium">Settings</p>
            <dl className="mt-3 space-y-3 text-sm">
              <Row k="Mode" v="Read-only. VeriQ never signs or sends transactions." />
              <Row k="Network" v={`${QMS_TESTNET.name} (chain ${QMS_TESTNET.chainId})`} />
              <Row k="RPC" v={QMS_TESTNET.rpcUrl} mono />
              <Row k="AI model" v={apiStatus ? (apiStatus.geminiConfigured ? apiStatus.model : 'Not configured (direct mode)') : 'API unreachable'} />
              <Row k="Network refresh" v="Every 15 seconds" />
            </dl>
          </Popover>
        </div>

        <div className="relative">
          <button className="pill-btn relative" aria-label="System activity" onClick={() => toggle('bell')}>
            <Bell size={18} />
            {unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-mint" />}
          </button>
          <Popover open={panel === 'bell'} onClose={() => setPanel(null)}>
            <p className="font-display text-base font-medium">System activity</p>
            {events.length === 0 ? (
              <p className="mt-3 text-sm text-mute">No activity yet. Network checks will appear here.</p>
            ) : (
              <ul className="mt-3 max-h-72 space-y-2.5 overflow-auto pr-1">
                {events.map((e) => (
                  <li key={e.id} className="flex gap-2.5 text-sm">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', e.level === 'error' ? 'bg-red-400' : e.level === 'warn' ? 'bg-amber-300' : 'bg-mint')} />
                    <span className="min-w-0">
                      <span className="block text-neutral-200">{e.message}</span>
                      <span className="text-xs text-mute">{timeAgo(e.at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Popover>
        </div>

        <div className="relative">
          <button
            className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-white/20 to-white/5 text-mint ring-1 ring-white/10"
            aria-label="Session"
            onClick={() => toggle('profile')}
          >
            <ShieldCheck size={20} />
            <span className={cn('absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border-2 border-[#262628]', online ? 'bg-mint' : 'bg-red-400')} />
          </button>
          <Popover open={panel === 'profile'} onClose={() => setPanel(null)}>
            <p className="font-display text-base font-medium">Read-only session</p>
            <p className="mt-2 text-sm text-mute">No wallet is connected and VeriQ never asks for keys or seed phrases. Look up any public address or transaction.</p>
            <a
              href={QMS_TESTNET.explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-sm text-mint hover:underline"
            >
              Open QMSScan <ArrowUpRight size={14} />
            </a>
          </Popover>
        </div>
      </div>
    </header>
    <CommandForm className="flex md:hidden" />
    </>
  )
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd className={cn('mt-0.5 break-all text-neutral-200', mono && 'font-mono text-xs')}>{v}</dd>
    </div>
  )
}

function CommandForm({ className, inputRef }: { className?: string; inputRef?: RefObject<HTMLInputElement> }) {
  const { command } = useApp()
  const [q, setQ] = useState('')
  return (
    <form
      className={cn('h-11 items-center gap-2.5 rounded-full bg-white/[0.07] px-4 text-sm focus-within:ring-1 focus-within:ring-mint/50', className)}
      onSubmit={(e) => {
        e.preventDefault()
        command(q)
        setQ('')
        inputRef?.current?.blur()
      }}
    >
      <Search size={16} className="shrink-0 text-mute" />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Ask, or paste an address / tx hash"
        aria-label="Command bar"
        className="min-w-0 flex-1 bg-transparent text-neutral-200 outline-none placeholder:text-mute"
      />
      {inputRef && <kbd className="hidden rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-mute lg:block">Ctrl K</kbd>}
    </form>
  )
}
