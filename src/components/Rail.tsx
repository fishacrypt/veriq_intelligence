import { Activity, Boxes, Code2, LayoutGrid, ReceiptText, Sparkles, Wallet, type LucideIcon } from 'lucide-react'
import { useApp, type ViewId } from '@/state/AppContext'
import { cn } from '@/lib/cn'

const ITEMS: { id: ViewId; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'network', label: 'Network', icon: Activity },
  { id: 'ecosystem', label: 'Ecosystem', icon: Boxes },
  { id: 'wallet', label: 'Wallet Intelligence', icon: Wallet },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'developers', label: 'Developer Resources', icon: Code2 },
]

export function Rail() {
  const { view, setView } = useApp()
  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-[460px] -translate-x-1/2 items-center justify-between gap-1 rounded-full border border-white/10 bg-[#202022]/90 p-1.5 shadow-2xl backdrop-blur-xl lg:static lg:z-auto lg:w-[60px] lg:max-w-none lg:translate-x-0 lg:flex-col lg:justify-start lg:gap-3 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none"
    >
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const active = view === id
        return (
          <button
            key={id}
            onClick={() => setView(id)}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group relative flex h-11 w-11 items-center justify-center rounded-full transition lg:h-[54px] lg:w-[54px]',
              active
                ? 'bg-gradient-to-b from-white/25 to-white/[0.07] text-white ring-1 ring-white/15'
                : 'bg-white/[0.06] text-neutral-400 hover:bg-white/[0.12] hover:text-white',
            )}
          >
            <Icon size={20} strokeWidth={active ? 2.2 : 1.8} className={active ? 'text-mint' : ''} />
            <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 hidden -translate-y-1/2 whitespace-nowrap rounded-xl bg-black/90 px-3 py-1.5 text-xs text-white opacity-0 shadow-xl transition group-hover:opacity-100 group-focus-visible:opacity-100 lg:block">
              {label}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
