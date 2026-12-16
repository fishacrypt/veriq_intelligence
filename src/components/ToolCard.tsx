import { ArrowUpRight, Check, Loader2, TriangleAlert } from 'lucide-react'
import type { ToolCall } from '@/state/ChatContext'
import type { NetworkStatus, RecentBlocks, TransactionInfo, WalletInfo } from '@/lib/qms-types'
import { formatInt, formatQms, shorten } from '@/lib/format'

const LABELS: Record<string, string> = {
  getNetworkStatus: 'Network status',
  getRecentBlocks: 'Recent blocks',
  getWalletInfo: 'Wallet lookup',
  getTransaction: 'Transaction lookup',
  getEcosystem: 'Ecosystem registry',
}
export const toolLabel = (n: string) => LABELS[n] ?? n

function Summary({ call }: { call: ToolCall }) {
  const o = call.output as Record<string, unknown> | undefined
  if (!o) return null
  if (o.ok === false) return <span className="text-red-300">{typeof o.error === 'string' ? o.error : 'Failed'}</span>
  switch (call.name) {
    case 'getNetworkStatus': {
      const s = o as unknown as NetworkStatus
      return (
        <span>
          Chain {s.chainId} · block {s.latestBlock !== undefined ? formatInt(s.latestBlock) : '-'} · {s.latencyMs} ms
        </span>
      )
    }
    case 'getRecentBlocks': {
      const r = o as unknown as RecentBlocks
      return <span>{r.blocks.length} blocks read</span>
    }
    case 'getWalletInfo': {
      const w = o as unknown as WalletInfo
      return (
        <span>
          {w.address && shorten(w.address)} · {formatQms(w.balance)} QMS
        </span>
      )
    }
    case 'getTransaction': {
      const t = o as unknown as TransactionInfo
      return <span>{t.found === false ? 'Not found' : `${t.status} · block ${t.blockNumber ?? 'pending'}`}</span>
    }
    default:
      return <span>Loaded</span>
  }
}

export function ToolCard({ call }: { call: ToolCall }) {
  const o = call.output as { explorerUrl?: string } | undefined
  const running = call.state === 'running'
  const failed = call.state === 'error' || (call.output as { ok?: boolean } | undefined)?.ok === false
  return (
    <div className="my-2 flex items-center gap-3 rounded-2xl bg-black/25 px-3.5 py-2.5 text-sm ring-1 ring-white/[0.06]" role="status">
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${failed ? 'bg-red-500/15 text-red-300' : 'bg-mint-deep text-mint'}`}>
        {running ? <Loader2 size={14} className="animate-spin" /> : failed ? <TriangleAlert size={14} /> : <Check size={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-neutral-200">{running ? `Querying ${toolLabel(call.name).toLowerCase()}…` : toolLabel(call.name)}</p>
        <p className="truncate text-xs text-mute">{running ? 'Live read from QMS Testnet RPC' : call.state === 'error' ? call.error : <Summary call={call} />}</p>
      </div>
      {o?.explorerUrl && (
        <a href={o.explorerUrl} target="_blank" rel="noopener noreferrer" aria-label="Open in explorer" className="text-mute hover:text-mint">
          <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  )
}
