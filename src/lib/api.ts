import type { ApiStatus, BlockInfo, EcosystemInfo, FinalityStatus, NetworkStatus, RecentBlocks, TransactionInfo, WalletInfo } from './qms-types'

/**
 * The API is always same-origin under `/api`:
 *  - development: the Vite dev server proxies `/api` to the local backend (localhost:3001),
 *  - production: Vercel serves the API Functions from the same domain.
 */
export function apiUrl(path: string): string {
  return `/api${path}`
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(apiUrl(path), { signal, headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`VeriQ API responded ${res.status}`)
  return (await res.json()) as T
}

export const api = {
  status: (s?: AbortSignal) => get<ApiStatus>('/status', s),
  network: (s?: AbortSignal) => get<NetworkStatus>('/network', s),
  blocks: (count: number, s?: AbortSignal) => get<RecentBlocks>(`/blocks?count=${count}`, s),
  finality: (s?: AbortSignal) => get<FinalityStatus>('/finality', s),
  block: (identifier: string) => get<BlockInfo>(`/block/${encodeURIComponent(identifier)}`),
  ecosystem: (s?: AbortSignal) => get<EcosystemInfo>('/ecosystem', s),
  wallet: (address: string) => get<WalletInfo>(`/wallet/${encodeURIComponent(address)}`),
  tx: (hash: string) => get<TransactionInfo>(`/tx/${encodeURIComponent(hash)}`),
}

export const isAddressLike = (v: string) => /^0x[a-fA-F0-9]{40}$/.test(v.trim())
export const isHashLike = (v: string) => /^0x[a-fA-F0-9]{64}$/.test(v.trim())
