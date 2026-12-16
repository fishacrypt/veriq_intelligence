import { useState } from 'react'
import { NetworkVisual } from '@/components/NetworkVisual'
import { NetworkActivityCard, NetworkOverviewCard, StatTiles, StatusChip } from '@/components/NetworkCards'
import { AskBar, EcosystemCard, IntelligenceCard } from '@/components/OverviewParts'
import { useBlocks } from '@/state/useBlocks'
import { useNetwork } from '@/state/NetworkContext'

export function OverviewView() {
  const [count, setCount] = useState(20)
  const { blocks, loading, error } = useBlocks(count)
  const { status } = useNetwork()

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(420px,490px)]">
      {/* Main feature area */}
      <section className="relative flex min-w-0 flex-col gap-4 rounded-[32px] bg-[radial-gradient(ellipse_at_50%_35%,rgba(255,255,255,0.07),transparent_65%)] p-1">
        <div className="order-1 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label">QMS ecosystem intelligence</p>
            <h1 className="mt-2 max-w-md text-balance font-display text-[34px] font-medium leading-[1.05] tracking-[-0.03em] sm:text-[42px]">
              Intelligence you can <span className="text-mint">verify.</span>
            </h1>
          </div>
          <StatusChip />
        </div>

        {/* Below 2xl the stage dissolves into the column (visual, ask bar, then cards).
            At 2xl the glass cards flank the network visual. */}
        <div className="contents 2xl:order-2 2xl:grid 2xl:grid-cols-[236px_minmax(0,1fr)_236px] 2xl:items-center 2xl:gap-4">
          <div className="relative order-2 h-[260px] sm:h-[320px] 2xl:col-start-2 2xl:row-start-1 2xl:-mx-24 2xl:h-[470px]">
            <NetworkVisual blocks={blocks} online={Boolean(status?.ok)} />
          </div>
          <div className="order-4 grid items-start gap-4 sm:grid-cols-2 2xl:contents">
            <EcosystemCard className="2xl:col-start-1 2xl:row-start-1 2xl:self-end" />
            <IntelligenceCard className="2xl:col-start-3 2xl:row-start-1 2xl:self-start" />
          </div>
        </div>

        <AskBar className="order-3 2xl:mt-auto 2xl:pt-2" />
      </section>

      {/* Right-side information panels */}
      <aside className="flex min-w-0 flex-col gap-4">
        <NetworkOverviewCard />
        <StatTiles />
        <NetworkActivityCard count={count} onCount={setCount} blocks={blocks} loading={loading} error={error} />
      </aside>
    </div>
  )
}
