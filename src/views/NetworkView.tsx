import { useState } from 'react'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { ActivityChart, RANGES, StatusChip, useTick } from '@/components/NetworkCards'
import { useBlocks } from '@/state/useBlocks'
import { useNetwork } from '@/state/NetworkContext'
import { useApp } from '@/state/AppContext'
import { QMS_TESTNET, explorerBlockUrl } from '@/lib/qms-network'
import { formatInt, timeAgo } from '@/lib/format'
import { cn } from '@/lib/cn'

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[22px] bg-panel2/60 p-4">
      <p className="label">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-medium tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
    </div>
  )
}

export function NetworkView() {
  const [count, setCount] = useState(20)
  const { blocks, loading, error } = useBlocks(count)
  const { status, apiError, loading: netLoading } = useNetwork()
  const { ask } = useApp()
  useTick()
  const ok = status?.ok
  const rows = [...blocks].reverse().slice(0, 12)
  const avgBlockTime = blocks.length > 1 ? (blocks[blocks.length - 1].timestamp - blocks[0].timestamp) / (blocks.length - 1) : null

  return (
    <div className="space-y-5">
      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-[26px] font-medium">{QMS_TESTNET.name}</h2>
          <StatusChip />
          <button onClick={() => ask('Give me a live status report of QMS Testnet.')} className="ml-auto inline-flex items-center gap-2 rounded-full bg-mint px-4 py-2 text-sm font-medium text-black">
            <Sparkles size={15} /> Explain with VeriQ
          </button>
        </div>
        {(apiError || (status && !status.ok)) && (
          <p className="mt-4 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-200" role="alert">
            {apiError ?? status?.error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Chain ID" value={ok ? String(status.chainId) : netLoading ? '…' : '-'} sub={ok ? (status.chainIdMatches ? 'Matches expected 19480' : 'Does not match 19480') : `Expected ${QMS_TESTNET.chainId}`} />
          <Stat label="Latest block" value={ok && status.latestBlock !== undefined ? formatInt(status.latestBlock) : '-'} sub={ok ? `${status.latestBlockTxCount} txs, ${timeAgo(status.latestBlockTimestamp)}` : undefined} />
          <Stat label="RPC latency" value={ok ? `${status.latencyMs} ms` : '-'} sub="Single eth_blockNumber round trip" />
          <Stat label="Last check" value={status ? timeAgo(status.checkedAt) : '-'} sub={avgBlockTime ? `Avg block time ${avgBlockTime.toFixed(1)}s (last ${blocks.length})` : undefined} />
        </div>
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-xl font-medium">Network activity</h3>
          <div className="ml-auto flex gap-2">
            {RANGES.map((r) => (
              <button key={r} onClick={() => setCount(r)} className={cn('rounded-full px-3 py-1.5 text-xs transition', count === r ? 'bg-gradient-to-b from-white/20 to-white/5 text-white ring-1 ring-white/15' : 'bg-white/[0.06] text-mute hover:text-white')}>
                {r} blocks
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <ActivityChart blocks={blocks} loading={loading} error={error} />
        </div>
      </section>

      <section className="card overflow-hidden p-2">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="label">
                <th className="px-4 py-3 font-medium">Block</th>
                <th className="px-4 py-3 font-medium">Age</th>
                <th className="px-4 py-3 font-medium">Txs</th>
                <th className="px-4 py-3 font-medium">Gas used</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-mute">{loading ? 'Loading blocks…' : (error ?? 'No blocks available.')}</td>
                </tr>
              )}
              {rows.map((b) => (
                <tr key={b.number} className="border-t border-line tabular-nums">
                  <td className="px-4 py-3">
                    <a href={explorerBlockUrl(b.number)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-mint hover:underline">
                      {formatInt(b.number)} <ArrowUpRight size={12} />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-neutral-300">{timeAgo(b.timestamp * 1000)}</td>
                  <td className="px-4 py-3 text-neutral-300">{b.txCount}</td>
                  <td className="px-4 py-3 text-neutral-300">{((b.gasUsed / b.gasLimit) * 100).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
