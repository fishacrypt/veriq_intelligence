import { formatUnits, getAddress, isAddress } from 'viem'
import { QMS_TESTNET, explorerAddressUrl } from '../src/lib/qms-network.js'

const API = 'https://testnet.qmsscan.io/api/v2'
const now = () => new Date().toISOString()
const PAGE_SIZE = 20
const MAX_PAGE = 100

type ExplorerResult<T> = { ok: boolean; checkedAt: string; source: 'QMSScan indexed explorer'; address?: string; page?: number; items?: T[]; nextPage?: number | null; error?: string; errorKind?: 'invalid-input' | 'explorer-error' }

async function getJson(path: string): Promise<any> {
  const response = await fetch(`${API}${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(7000) })
  if (!response.ok) throw new Error(`Explorer returned HTTP ${response.status}`)
  return response.json()
}

function validAddress(value: string): string | null {
  if (!isAddress(value)) return null
  try { return getAddress(value) } catch { return null }
}

function amount(raw: string | number | null | undefined, decimals: number | null | undefined): string | null {
  if (raw == null) return null
  try { return formatUnits(BigInt(raw), Number.isInteger(decimals) && Number(decimals) >= 0 && Number(decimals) <= 255 ? Number(decimals) : 0) } catch { return null }
}

export async function getAddressActivity(input: string, cursor?: string): Promise<ExplorerResult<any>> {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address || (cursor && cursor.length > 2000)) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input', error: 'Provide a valid address and a valid pagination cursor.' }
  try {
    const params = cursor ? JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) : null\n    const query = params && typeof params === 'object' ? `?${new URLSearchParams(params)}` : ''\n    const data = await getJson(`/addresses/${address}/transactions${query}`)
    const items = (Array.isArray(data.items) ? data.items : []).map((tx: any) => ({
      hash: tx.hash ?? null,
      timestamp: tx.timestamp ?? null,
      status: tx.status ?? (tx.result === 'success' ? 'success' : 'unknown'),
      method: tx.method ?? null,
      from: tx.from?.hash ?? null,
      to: tx.to?.hash ?? null,
      value: amount(tx.value, 18),
      fee: tx.fee?.value != null ? amount(tx.fee.value, 18) : null,
      gasUsed: tx.gas_used ?? null,
      blockNumber: tx.block ?? null,
      direction: tx.from?.hash?.toLowerCase() === address.toLowerCase() ? 'outgoing' : tx.to?.hash?.toLowerCase() === address.toLowerCase() ? 'incoming' : 'interaction',
      explorerUrl: tx.hash ? `${QMS_TESTNET.explorerUrl}/tx/${tx.hash}` : null,
    }))
    const totalPages = Number(data.total_pages ?? 1)
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer', address, items, nextPage: data.next_page_params ? Buffer.from(JSON.stringify(data.next_page_params)).toString('base64url') : null }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, page, errorKind: 'explorer-error', error: e instanceof Error ? e.message : 'Address activity lookup failed.' }
  }
}

export async function getAddressTokenTransfers(input: string, cursor?: string): Promise<ExplorerResult<any>> {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address || (cursor && cursor.length > 2000)) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input', error: 'Provide a valid address and a valid pagination cursor.' }
  try {
    const params = cursor ? JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) : null\n    const query = params && typeof params === 'object' ? `?${new URLSearchParams(params)}` : ''\n    const data = await getJson(`/addresses/${address}/token-transfers${query}`)
    const items = (Array.isArray(data.items) ? data.items : []).map((entry: any) => {
      const token = entry.token ?? {}
      return {
        transactionHash: entry.tx_hash ?? entry.transaction_hash ?? null,
        timestamp: entry.timestamp ?? null,
        from: entry.from?.hash ?? null,
        to: entry.to?.hash ?? null,
        token: token.name ?? token.symbol ?? null,
        symbol: token.symbol ?? null,
        tokenAddress: token.address ?? null,
        decimals: token.decimals ?? null,
        amount: amount(entry.total?.value ?? entry.amount, token.decimals),
        direction: entry.from?.hash?.toLowerCase() === address.toLowerCase() ? 'outgoing' : 'incoming',
      }
    })
    const totalPages = Number(data.total_pages ?? 1)
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer', address, page, items, nextPage: page < totalPages && items.length ? page + 1 : null }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, page, errorKind: 'explorer-error', error: e instanceof Error ? e.message : 'Token transfer lookup failed.' }
  }
}

export async function getContractMetadata(input: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input' as const, error: 'Provide a valid contract address.' }
  try {
    const data = await getJson(`/smart-contracts/${address}`)
    return {
      ok: true, checkedAt, source: 'QMSScan indexed explorer', address,
      isVerified: Boolean(data.is_verified),
      name: data.name ?? null,
      compilerVersion: data.compiler_version ?? null,
      optimizationEnabled: data.optimization_enabled ?? null,
      evmVersion: data.evm_version ?? null,
      abiAvailable: Array.isArray(data.abi),
      explorerUrl: explorerAddressUrl(address),
    }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Contract metadata lookup failed.' }
  }
}
