import { useEffect, useState, type ReactNode } from 'react'
import { ArrowUpRight, Loader2, Search, Sparkles, TriangleAlert } from 'lucide-react'
import { api, isAddressLike, isHashLike } from '@/lib/api'
import { useApp } from '@/state/AppContext'
import { QMS_TESTNET } from '@/lib/qms-network'
import { formatInt, formatQms } from '@/lib/format'
import type { TransactionInfo, WalletInfo } from '@/lib/qms-types'
import { cn } from '@/lib/cn'

function Field({ label, children, mono }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="rounded-[20px] bg-panel2/60 p-4">
      <p className="label">{label}</p>
      <div className={cn('mt-1.5 break-all text-[15px] text-neutral-100', mono && 'font-mono text-[13px]')}>{children}</div>
    </div>
  )
}

function LookupShell<T extends { ok: boolean; error?: string }>({
  title,
  blurb,
  placeholder,
  kind,
  valid,
  fetcher,
  render,
  explainPrompt,
}: {
  title: string
  blurb: string
  placeholder: string
  kind: 'wallet' | 'tx'
  valid: (v: string) => boolean
  fetcher: (v: string) => Promise<T>
  render: (r: T) => ReactNode
  explainPrompt: (v: string) => string
}) {
  const { lookup, ask } = useApp()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [queried, setQueried] = useState('')

  const run = async (v: string) => {
    const value = v.trim()
    if (!valid(value)) {
      setError(kind === 'wallet' ? 'Enter a valid public address: 0x followed by 40 hex characters.' : 'Enter a valid transaction hash: 0x followed by 64 hex characters.')
      setResult(null)
      return
    }
    setError(null)
    setLoading(true)
    setQueried(value)
    try {
      setResult(await fetcher(value))
    } catch (e) {
      setResult(null)
      setError(e instanceof Error ? e.message : 'Lookup failed.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (lookup && lookup.kind === kind) {
      setInput(lookup.value)
      void run(lookup.value)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup?.nonce])

  return (
    <div className="space-y-5">
      <section className="card p-6">
        <h2 className="font-display text-[26px] font-medium">{title}</h2>
        <p className="mt-1 max-w-xl text-sm text-mute">{blurb}</p>
        <form
          className="mt-5 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault()
            void run(input)
          }}
        >
          <div className="flex h-12 flex-1 items-center gap-2.5 rounded-full bg-white/[0.07] px-4 focus-within:ring-1 focus-within:ring-mint/50">
            <Search size={16} className="text-mute" />
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={placeholder} aria-label={title} spellCheck={false} className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none placeholder:font-sans placeholder:text-mute" />
          </div>
          <button type="submit" disabled={loading || !input.trim()} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-mint px-6 text-sm font-medium text-black disabled:opacity-50">
            {loading && <Loader2 size={15} className="animate-spin" />} Look up
          </button>
        </form>
        <p className="mt-3 text-xs text-mute">Public data only. Never paste private keys or seed phrases.</p>
      </section>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/20" role="alert">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
        </div>
      )}
      {loading && <div className="skeleton h-40 w-full" />}
      {!loading && result && (
        <section className="card animate-fadeUp p-6">
          {result.ok ? (
            <>
              {render(result)}
              <button onClick={() => ask(explainPrompt(queried))} className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/20">
                <Sparkles size={15} className="text-mint" /> Explain with VeriQ
              </button>
            </>
          ) : (
            <p className="flex items-start gap-2.5 text-sm text-red-200" role="alert">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {result.error ?? 'Lookup failed.'}
            </p>
          )}
        </section>
      )}
      {!loading && !result && !error && <p className="rounded-[24px] border border-dashed border-white/10 p-8 text-center text-sm text-mute">Results from {QMS_TESTNET.name} appear here.</p>}
    </div>
  )
}

export function WalletView() {
  return (
    <LookupShell<WalletInfo>
      title="Wallet intelligence"
      blurb="Look up any public QMS Testnet address: balance, activity and whether it is a contract."
      placeholder="0x… public address"
      kind="wallet"
      valid={isAddressLike}
      fetcher={api.wallet}
      explainPrompt={(v) => `Look up the wallet ${v} on QMS Testnet and explain what you find.`}
      render={(w) => (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Address" mono>{w.address}</Field>
          </div>
          <Field label="Balance"><span className="font-display text-2xl tabular-nums">{formatQms(w.balance, 6)}</span> <span className="text-mute">QMS</span></Field>
          <Field label="Type">{w.kind === 'contract' ? 'Smart contract' : 'Externally owned account'}</Field>
          <Field label="Transactions sent">{formatInt(w.transactionCount ?? 0)}</Field>
          <Field label="Explorer">
            <a href={w.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-mint hover:underline">Open in QMSScan <ArrowUpRight size={14} /></a>
          </Field>
        </div>
      )}
    />
  )
}

export function TransactionsView() {
  return (
    <LookupShell<TransactionInfo>
      title="Transaction intelligence"
      blurb="Inspect any public QMS Testnet transaction by hash: status, parties, value, gas and fees."
      placeholder="0x… transaction hash"
      kind="tx"
      valid={isHashLike}
      fetcher={api.tx}
      explainPrompt={(v) => `Inspect transaction ${v} on QMS Testnet and explain what happened.`}
      render={(t) =>
        t.found === false ? (
          <p className="text-sm text-neutral-300">No transaction with this hash exists on {QMS_TESTNET.name}. It may be on another network or not yet broadcast.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
              <span className={cn('chip', t.status === 'success' && 'bg-mint-deep text-mint', t.status === 'reverted' && 'bg-red-500/15 text-red-300')}>{t.status}</span>
              <span className="chip">{t.kind?.replace(/-/g, ' ')}</span>
            </div>
            <Field label="From" mono>{t.from}</Field>
            <Field label="To" mono>{t.to ?? `New contract ${t.contractAddress ?? ''}`}</Field>
            <Field label="Value"><span className="tabular-nums">{formatQms(t.value, 8)}</span> QMS</Field>
            <Field label="Fee">{t.fee ? `${formatQms(t.fee, 8)} QMS` : 'Pending'}</Field>
            <Field label="Block">{t.blockNumber !== undefined ? formatInt(t.blockNumber) : 'Not yet included'}</Field>
            <Field label="Gas used / price">{t.gasUsed ?? '-'} · {t.gasPriceGwei ? `${Number(t.gasPriceGwei).toFixed(2)} gwei` : '-'}</Field>
            {t.methodSelector && <Field label="Method selector" mono>{t.methodSelector}</Field>}
            <Field label="Logs emitted">{t.logCount ?? '-'}</Field>
            <div className="sm:col-span-2">
              <a href={t.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-mint hover:underline">Open in QMSScan <ArrowUpRight size={14} /></a>
            </div>
          </div>
        )
      }
    />
  )
}
