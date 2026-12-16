import type { ApiStatus, EcosystemInfo, NetworkStatus, RecentBlocks, TransactionInfo, WalletInfo } from './qms-types'

/**
 * Where the VeriQ API lives.
 *  - Development: always `/api`, which the Vite dev server proxies to localhost:3001.
 *  - Production build: `VITE_API_URL` (an https:// URL, or a same-origin path such as `/api` if the host proxies it).
 * Only a public URL belongs in VITE_API_URL. Never put a secret in any VITE_ variable: it ships to the browser.
 */
function resolveApiBase(): string {
  if (import.meta.env.DEV) return '/api'
  const raw = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
  if (!raw) return ''
  return /^https?:\/\//i.test(raw) || raw.startsWith('/') ? raw : ''
}

const API_BASE = resolveApiBase()

export function apiUrl(path: string): string {
  if (!API_BASE) {
    throw new Error('The API address is not configured. Set VITE_API_URL when building the frontend.')
  }
  return `${API_BASE}${path}`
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
  ecosystem: (s?: AbortSignal) => get<EcosystemInfo>('/ecosystem', s),
  wallet: (address: string) => get<WalletInfo>(`/wallet/${encodeURIComponent(address)}`),
  tx: (hash: string) => get<TransactionInfo>(`/tx/${encodeURIComponent(hash)}`),
}

export const isAddressLike = (v: string) => /^0x[a-fA-F0-9]{40}$/.test(v.trim())
export const isHashLike = (v: string) => /^0x[a-fA-F0-9]{64}$/.test(v.trim())
