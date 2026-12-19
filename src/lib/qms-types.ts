/** Wire types shared by the API server and the UI. All values come from the QMS RPC. */

export interface NetworkStatus {
  ok: boolean
  checkedAt: string
  rpcUrl: string
  latencyMs?: number
  chainId?: number
  expectedChainId: number
  chainIdMatches?: boolean
  latestBlock?: number
  latestBlockTimestamp?: string
  latestBlockAgeSeconds?: number
  latestBlockTxCount?: number
  /** Non-fatal problems, e.g. a secondary RPC call failed while the main one succeeded. */
  warnings?: string[]
  error?: string
}

/** Why a lookup did not produce data. Lets callers tell bad input from an RPC failure from "not found". */
export type ErrorKind = 'invalid-input' | 'rpc-error'

export interface BlockSummary {
  number: number
  timestamp: number
  txCount: number
  gasUsed: number
  gasLimit: number
}

export interface RecentBlocks {
  ok: boolean
  checkedAt: string
  blocks: BlockSummary[]
  /** Set when some requested blocks could not be read; `blocks` then holds only the ones that were. */
  warnings?: string[]
  errorKind?: ErrorKind
  error?: string
}

export interface FinalityStatus {
  ok: boolean
  checkedAt: string
  latestBlock?: number
  safeBlock?: number
  finalizedBlock?: number
  blocksUntilFinality?: number
  warnings?: string[]
  errorKind?: ErrorKind
  error?: string
}

export interface BlockInfo {
  ok: boolean
  found?: boolean
  number?: number
  hash?: string
  parentHash?: string
  timestamp?: string
  txCount?: number
  gasUsed?: string
  gasLimit?: string
  finality?: 'finalized' | 'unfinalized' | 'unknown'
  finalizedBlock?: number
  explorerUrl?: string
  checkedAt: string
  errorKind?: ErrorKind
  error?: string
}

export interface WalletInfo {
  ok: boolean
  address?: string
  balance?: string
  balanceWei?: string
  symbol?: string
  transactionCount?: number
  kind?: 'contract' | 'externally-owned-account'
  explorerUrl?: string
  checkedAt: string
  errorKind?: ErrorKind
  error?: string
}

export interface TransactionInfo {
  ok: boolean
  found?: boolean
  hash?: string
  status?: 'success' | 'reverted' | 'pending' | 'unknown'
  kind?: 'native-transfer' | 'contract-call' | 'contract-deployment'
  from?: string
  to?: string | null
  contractAddress?: string | null
  value?: string
  blockNumber?: number
  blockTimestamp?: string
  finality?: 'finalized' | 'unfinalized' | 'unknown'
  finalizedBlock?: number
  gasUsed?: string
  gasPriceGwei?: string
  fee?: string
  logCount?: number
  methodSelector?: string | null
  inputData?: string
  logs?: { address: string; topics: string[]; data: string; logIndex: number | null }[]
  nonce?: number
  explorerUrl?: string
  checkedAt: string
  errorKind?: ErrorKind
  error?: string
}

export interface EcosystemInfo {
  projects: { name: string; description: string; url?: string }[]
  resources: { label: string; description: string; url: string }[]
}

/** NDJSON events streamed from /api/chat. */
export type ChatEvent =
  | { type: 'meta'; mode: 'gemini' | 'direct' | 'rpc'; model?: string }
  | { type: 'text'; text: string }
  | { type: 'tool-call'; id: string; name: string; input: unknown }
  | { type: 'tool-result'; id: string; name: string; output: unknown }
  | { type: 'tool-error'; id: string; name: string; error: string }
  | { type: 'error'; message: string }
  | { type: 'done' }

export interface ApiStatus {
  geminiConfigured: boolean
  model: string
}
