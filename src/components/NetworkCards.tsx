import { useEffect, useState } from 'react'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { AreaChart, MultiLineChart } from './Chart'
import { useNetwork } from '@/state/NetworkContext'
import { QMS_TESTNET, explorerBlockUrl } from '@/lib/qms-network'
import { formatInt, timeAgo } from '@/lib/format'
import type { BlockSummary } from '@/lib/qms-types'
import { cn } from '@/lib/cn'

/** Re-render every second so relative times stay honest. */
export function useTick(ms = 1000) {
  const [, setT] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setT((t) => t + 1), ms)
    return () => clearInterval(id)
  }, [ms])
}

export function StatusChip() {
  const { status, apiError, loading } = useNetwork()
  if (loading && !status) return <span className="chip">Checking…</span>
  if (apiError) return <span className="chip bg-red-500/15 text-red-300">API offline</span>
  if (!status?.ok) return <span className="chip bg-red-500/15 text-red-300">RPC offline</span>
  if (status.chainIdMatches === false) return <span className="chip bg-amber-400/15 text-amber-200">Chain mismatch</span>
  return (
    <span className="chip-mint">
      <span className="h-1.5 w-1.5 rounded-full bg-mint" /> Online
    </span>
  )
}

/** Reference "Total balance" card: big number plus area chart (latency history). */
export function NetworkOverviewCard() {
  const { status, loading, apiError, latencyHistory, refresh } = useNetwork()
  const [spin, setSpin] = useState(false)
  useTick()
  const down = apiError || (status && !status.ok)
  return (
    <section className="card relative min-h-[216px] overflow-hidden p-6" aria-label="Network overview">
      <div className="relative z-10 flex items-center gap-2.5">
        <span className="text-[15px] text-mute">QMS network overview</span>
        <StatusChip />
        <button
          aria-label="Refresh network status"
          className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-mute transition hover:text-white"
          onClick={() => {
            setSpin(true)
            void refresh().finally(() => setSpin(false))
          }}
        >
          <RefreshCw size={14} className={spin ? 'animate-spin' : ''} />
        </button>
      </div>
      <div className="absolute inset-x-0 bottom-0 top-14 opacity-90">
        <AreaChart values={latencyHistory.map((s) => s.ms)} height={150} className="h-full w-full" />
      </div>
      <div className="relative z-10 mt-8">
        <p className="label">Latest block</p>
        {loading && !status ? (
          <div className="skeleton mt-2 h-11 w-52" />
        ) : down ? (
          <p className="mt-1 font-display text-3xl text-red-300">Unavailable</p>
        ) : (
          <a
            href={explorerBlockUrl(status?.latestBlock ?? '')}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-baseline gap-2 font-display text-[44px] font-medium leading-none tracking-tight tabular-nums hover:text-mint"
          >
            {status?.latestBlock !== undefined ? formatInt(status.latestBlock) : '-'}
          </a>
        )}
        <p className="mt-3 max-w-[70%] text-xs leading-relaxed text-mute">
          {down
            ? (apiError ?? status?.error)
            : latencyHistory.length < 2
              ? 'Collecting RPC latency samples…'
              : 'Chart: RPC latency per check (ms)'}
        </p>
      </div>
    </section>
  )
}

function Tile({ chip, title, sub, href, tone }: { chip: string; title: string; sub?: string; href?: string; tone?: 'ok' | 'bad' | 'neutral' }) {
  const body = (
    <div className="relative flex h-full min-h-[140px] flex-col justify-between overflow-hidden rounded-[24px] bg-gradient-to-b from-panel2 to-panel p-3.5 sm:min-h-[150px] sm:p-4 transition hover:from-[#38383b]">
      <div className="flex items-start justify-between">
        <span className={cn('chip whitespace-nowrap', tone === 'ok' && 'bg-mint-deep text-mint', tone === 'bad' && 'bg-red-500/15 text-red-300')}>{chip}</span>
        {href && <ArrowUpRight size={16} className="text-mute" />}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-[radial-gradient(ellipse_at_50%_100%,rgba(255,255,255,0.14),transparent_70%)]" />
      <div className="relative">
        <p className="font-display text-[18px] font-medium leading-tight tabular-nums sm:text-[22px]">{title}</p>
        {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
      </div>
    </div>
  )
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="block">
      {body}
    </a>
  ) : (
    body
  )
}

export function StatTiles() {
  const { status } = useNetwork()
  useTick()
  const ok = status?.ok
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
      <Tile
        chip={ok ? (status.chainIdMatches ? 'Verified' : 'Mismatch') : 'Chain ID'}
        tone={ok ? (status.chainIdMatches ? 'ok' : 'bad') : 'neutral'}
        title={ok ? String(status.chainId) : String(QMS_TESTNET.chainId)}
        sub={ok ? 'Chain ID' : 'Expected chain ID'}
      />
      <Tile chip="Latency" title={ok && status.latencyMs !== undefined ? `${status.latencyMs} ms` : '-'} sub="Round trip" />
      <Tile chip="Checked" title={status ? timeAgo(status.checkedAt) : '-'} sub={ok ? `Block ${timeAgo(status.latestBlockTimestamp)}` : 'Waiting'} />
    </div>
  )
}

export const RANGES = [10, 20, 50] as const

export function ActivityChart({ blocks, loading, error, compact }: { blocks: BlockSummary[]; loading: boolean; error: string | null; compact?: boolean }) {
  const tx = blocks.map((b) => b.txCount)
  const gas = blocks.map((b) => (b.gasLimit ? (b.gasUsed / b.gasLimit) * 100 : 0))
  const labels = blocks.length ? [blocks[0], blocks[Math.floor(blocks.length / 2)], blocks[blocks.length - 1]] : []
  return (
    <div>
      <div className={cn('relative', compact ? 'h-[150px]' : 'h-[200px]')}>
        {loading && blocks.length === 0 ? (
          <div className="skeleton h-full w-full" />
        ) : error && blocks.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-red-300">{error}</div>
        ) : blocks.length < 2 ? (
          <div className="flex h-full items-center justify-center text-sm text-mute">Not enough blocks to chart yet.</div>
        ) : (
          <MultiLineChart
            height={180}
            series={[
              { name: 'Transactions', color: '#7ee8a8', values: tx },
              { name: 'Gas used', color: '#f4f4f5', values: gas },
            ]}
          />
        )}
      </div>
      {labels.length > 0 && (
        <div className="mt-2 flex justify-between text-[11px] tabular-nums text-mute">
          {labels.map((b) => (
            <span key={b.number}>#{formatInt(b.number)}</span>
          ))}
        </div>
      )}
    </div>
  )
}

/** Reference "Briefcase" card. Range chips choose how many recent blocks are charted. */
export function NetworkActivityCard({ count, onCount, blocks, loading, error }: { count: number; onCount: (n: number) => void; blocks: BlockSummary[]; loading: boolean; error: string | null }) {
  const total = blocks.reduce((a, b) => a + b.txCount, 0)
  return (
    <section className="card p-6" aria-label="Network activity">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[22px] font-medium">Network activity</h3>
        <div className="flex items-center gap-3 text-xs text-mute">
          <span className="flex items-center gap-1.5">
            <i className="h-1.5 w-1.5 rounded-full bg-mint" />
            Transactions
          </span>
          <span className="flex items-center gap-1.5">
            <i className="h-1.5 w-1.5 rounded-full bg-white" />
            Gas used
          </span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => onCount(r)}
            className={cn('whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition', count === r ? 'bg-gradient-to-b from-white/20 to-white/5 text-white ring-1 ring-white/15' : 'bg-white/[0.06] text-mute hover:text-white')}
          >
            {r} blocks
          </button>
        ))}
        {blocks.length > 0 && <span className="ml-auto whitespace-nowrap text-xs tabular-nums text-mute">{formatInt(total)} txs</span>}
      </div>
      <div className="mt-4">
        <ActivityChart blocks={blocks} loading={loading} error={error} compact />
      </div>
    </section>
  )
}
