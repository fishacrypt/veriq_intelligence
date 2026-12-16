import { useState } from 'react'
import { ArrowUpRight, Check, Copy, Plug, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { ECOSYSTEM, QMS_FACTS } from '@/lib/qms-knowledge'
import { QMS_TESTNET } from '@/lib/qms-network'
import { useApp } from '@/state/AppContext'

function ResourceCard({ label, description, url }: { label: string; description: string; url: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="group rounded-[24px] bg-gradient-to-b from-panel2 to-panel p-5 ring-1 ring-white/[0.05] transition hover:ring-mint/40">
      <div className="flex items-start justify-between">
        <h3 className="font-display text-lg font-medium">{label}</h3>
        <ArrowUpRight size={16} className="text-mute transition group-hover:text-mint" />
      </div>
      <p className="mt-1.5 text-sm text-mute">{description}</p>
      <p className="mt-3 break-all font-mono text-xs text-neutral-400">{url}</p>
    </a>
  )
}

export function EcosystemView() {
  const { ask } = useApp()
  return (
    <div className="space-y-5">
      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-[26px] font-medium">Ecosystem</h2>
          <button onClick={() => ask('Give me an overview of the QMS ecosystem and what resources exist.')} className="ml-auto inline-flex items-center gap-2 rounded-full bg-mint px-4 py-2 text-sm font-medium text-black">
            <Sparkles size={15} /> Ask VeriQ
          </button>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-mute">
          QMS is an EVM network with chain ID {QMS_FACTS.chainId} and native currency {QMS_FACTS.nativeCurrency}. VeriQ only lists projects that are confirmed; nothing here is invented.
        </p>
      </section>

      <section className="card p-6">
        <h3 className="font-display text-xl font-medium">Projects</h3>
        {ECOSYSTEM.projects.length === 0 ? (
          <p className="mt-3 rounded-[20px] border border-dashed border-white/10 p-6 text-center text-sm text-mute">
            No ecosystem projects are registered yet. Add confirmed projects to <code className="font-mono text-mint">ECOSYSTEM.projects</code> in <code className="font-mono text-mint">src/lib/qms-knowledge.ts</code>.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ECOSYSTEM.projects.map((p) => (
              <div key={p.name} className="rounded-[20px] bg-panel2/60 p-4">
                <p className="font-medium">{p.name}</p>
                <p className="mt-1 text-sm text-mute">{p.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {ECOSYSTEM.resources.map((r) => (
          <ResourceCard key={r.label} {...r} />
        ))}
      </section>
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-panel2/60 p-4">
      <div className="min-w-0 flex-1">
        <p className="label">{label}</p>
        <p className="mt-1 break-all font-mono text-[13px] text-neutral-100">{value}</p>
      </div>
      <button
        aria-label={`Copy ${label}`}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-neutral-300 transition hover:text-white"
        onClick={() => {
          navigator.clipboard.writeText(value).then(
            () => {
              setDone(true)
              setTimeout(() => setDone(false), 1500)
            },
            () => toast.error('Copy is not available in this browser context.'),
          )
        }}
      >
        {done ? <Check size={16} className="text-mint" /> : <Copy size={16} />}
      </button>
    </div>
  )
}

type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> }

export function DevelopersView() {
  const addToWallet = async () => {
    const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum
    if (!eth) return toast.error('No browser wallet detected. Copy the settings below instead.')
    try {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: `0x${QMS_TESTNET.chainId.toString(16)}`,
            chainName: QMS_TESTNET.name,
            nativeCurrency: QMS_TESTNET.currency,
            rpcUrls: [QMS_TESTNET.rpcUrl],
            blockExplorerUrls: [QMS_TESTNET.explorerUrl],
          },
        ],
      })
      toast.success('Network request sent to your wallet.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Wallet declined the request.')
    }
  }
  const snippet = `import { createPublicClient, defineChain, http } from 'viem'

export const qmsTestnet = defineChain({
  id: ${QMS_TESTNET.chainId},
  name: '${QMS_TESTNET.name}',
  nativeCurrency: { name: 'QMS', symbol: 'QMS', decimals: 18 },
  rpcUrls: { default: { http: ['${QMS_TESTNET.rpcUrl}'] } },
  blockExplorers: { default: { name: 'QMSScan', url: '${QMS_TESTNET.explorerUrl}' } },
})

const client = createPublicClient({ chain: qmsTestnet, transport: http() })
const block = await client.getBlockNumber()`
  return (
    <div className="space-y-5">
      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-[26px] font-medium">Developer resources</h2>
          <button onClick={() => void addToWallet()} className="ml-auto inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/20">
            <Plug size={15} className="text-mint" /> Add network to wallet
          </button>
        </div>
        <p className="mt-2 text-sm text-mute">Everything needed to connect to {QMS_TESTNET.name}. Adding the network only asks your wallet to save settings; VeriQ never requests signatures.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <CopyRow label="Network name" value={QMS_TESTNET.name} />
          <CopyRow label="Chain ID" value={String(QMS_TESTNET.chainId)} />
          <CopyRow label="RPC URL" value={QMS_TESTNET.rpcUrl} />
          <CopyRow label="Currency symbol" value={`${QMS_TESTNET.currency.symbol} (${QMS_TESTNET.currency.decimals} decimals)`} />
          <CopyRow label="Explorer" value={QMS_TESTNET.explorerUrl} />
          <CopyRow label="Faucet" value={QMS_TESTNET.faucetUrl} />
        </div>
      </section>
      <section className="card p-6">
        <h3 className="font-display text-xl font-medium">Connect with viem</h3>
        <pre className="mt-3 overflow-x-auto rounded-[20px] bg-black/40 p-4 font-mono text-[12.5px] leading-relaxed text-neutral-300">{snippet}</pre>
        <button
          onClick={() => {
            navigator.clipboard.writeText(snippet).then(
              () => toast.success('Snippet copied'),
              () => toast.error('Copy is not available here.'),
            )
          }}
          className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/20"
        >
          <Copy size={14} /> Copy snippet
        </button>
      </section>
      <section className="grid gap-3 md:grid-cols-3">
        {ECOSYSTEM.resources.map((r) => (
          <ResourceCard key={r.label} {...r} />
        ))}
      </section>
    </div>
  )
}
