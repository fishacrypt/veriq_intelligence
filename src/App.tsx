import { AppProvider, useApp } from '@/state/AppContext'
import { ChatProvider } from '@/state/ChatContext'
import { NetworkProvider } from '@/state/NetworkContext'
import { Header } from '@/components/Header'
import { Rail } from '@/components/Rail'
import { OverviewView } from '@/views/OverviewView'
import { AssistantView } from '@/views/AssistantView'
import { NetworkView } from '@/views/NetworkView'
import { TransactionsView, WalletView } from '@/views/LookupViews'
import { DevelopersView, EcosystemView } from '@/views/InfoViews'

function Views() {
  const { view } = useApp()
  switch (view) {
    case 'assistant':
      return <AssistantView />
    case 'network':
      return <NetworkView />
    case 'ecosystem':
      return <EcosystemView />
    case 'wallet':
      return <WalletView />
    case 'transactions':
      return <TransactionsView />
    case 'developers':
      return <DevelopersView />
    default:
      return <OverviewView />
  }
}

function Shell() {
  return (
    <div className="min-h-dvh p-2.5 sm:p-5 lg:p-7">
      <div className="mx-auto flex min-h-[calc(100dvh-20px)] max-w-[1560px] flex-col gap-5 rounded-[28px] bg-shell p-3 pb-[6.5rem] sm:pb-[6.5rem] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/[0.05] sm:rounded-[36px] sm:p-5 lg:min-h-[calc(100dvh-56px)] lg:pb-6">
        <Header />
        <div className="grid flex-1 gap-5 lg:grid-cols-[60px_minmax(0,1fr)] lg:gap-6">
          <Rail />
          <main className="min-w-0 animate-fadeUp">
            <Views />
          </main>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <NetworkProvider>
      <ChatProvider>
        <AppProvider>
          <Shell />
        </AppProvider>
      </ChatProvider>
    </NetworkProvider>
  )
}
