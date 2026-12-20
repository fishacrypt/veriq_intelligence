import { formatUnits, getAddress, isAddress, parseUnits } from 'viem'
import { QMS_TESTNET, explorerAddressUrl } from '../src/lib/qms-network.js'

const API = 'https://testnet.qmsscan.io/api/v2'
const now = () => new Date().toISOString()

type ExplorerResult<T> = {
  ok: boolean
  checkedAt: string
  source: 'QMSScan indexed explorer'
  address?: string
  items?: T[]
  nextPage?: string | null
  error?: string
  errorKind?: 'invalid-input' | 'explorer-error'
}

async function getJson(path: string): Promise<any> {
  const response = await fetch(`${API}${path}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) throw new Error(`Explorer returned HTTP ${response.status}`)
  return response.json()
}

function validAddress(value: string): string | null {
  if (!isAddress(value)) return null
  try { return getAddress(value) } catch { return null }
}

function parseCursor(cursor?: string): Record<string, string> | null {
  if (!cursor) return null
  if (cursor.length > 2000) throw new Error('Pagination cursor is too long.')
  const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid pagination cursor.')
  return Object.fromEntries(Object.entries(parsed).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value)).map(([key, value]) => [key, String(value)]))
}

function encodeCursor(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function amount(raw: string | number | null | undefined, decimals: number | null | undefined): string | null {
  if (raw == null) return null
  const places = Number.isInteger(decimals) && Number(decimals) >= 0 && Number(decimals) <= 255 ? Number(decimals) : 0
  try { return formatUnits(BigInt(raw), places) } catch { return null }
}

export async function getAddressActivity(input: string, cursor?: string): Promise<ExplorerResult<any>> {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input', error: 'Provide a valid QMS address.' }
  try {
    const params = parseCursor(cursor)
    const query = params ? `?${new URLSearchParams(params)}` : ''
    const data = await getJson(`/addresses/${address}/transactions${query}`)
    const items = (Array.isArray(data.items) ? data.items : []).slice(0, 50).map((tx: any) => ({
      hash: tx.hash ?? null,
      timestamp: tx.timestamp ?? null,
      status: tx.status ?? (tx.result === 'success' ? 'success' : 'unknown'),
      method: tx.method ?? null,
      from: tx.from?.hash ?? null,
      to: tx.to?.hash ?? null,
      value: amount(tx.value, 18),
      fee: tx.fee?.value != null ? amount(tx.fee.value, 18) : null,
      gasUsed: tx.gas_used ?? null,
      blockNumber: tx.block_number ?? tx.blockNumber ?? tx.block?.height ?? (typeof tx.block === 'number' || typeof tx.block === 'string' ? tx.block : null),
      direction: tx.from?.hash?.toLowerCase() === address.toLowerCase() ? 'outgoing' : tx.to?.hash?.toLowerCase() === address.toLowerCase() ? 'incoming' : 'interaction',
      explorerUrl: tx.hash ? `${QMS_TESTNET.explorerUrl}/tx/${tx.hash}` : null,
    }))
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer', address, items, nextPage: encodeCursor(data.next_page_params) }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, errorKind: 'explorer-error', error: e instanceof Error ? e.message : 'Address activity lookup failed.' }
  }
}

export async function getAddressTokenTransfers(input: string, cursor?: string): Promise<ExplorerResult<any>> {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input', error: 'Provide a valid QMS address.' }
  try {
    const params = parseCursor(cursor)
    const query = params ? `?${new URLSearchParams(params)}` : ''
    const data = await getJson(`/addresses/${address}/token-transfers${query}`)
    const items = (Array.isArray(data.items) ? data.items : []).slice(0, 50).map((entry: any) => {
      const token = entry.token ?? {}
      return {
        transactionHash: entry.tx_hash ?? entry.transaction_hash ?? entry.transaction?.hash ?? null,
        blockNumber: entry.block_number ?? entry.blockNumber ?? null,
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
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer', address, items, nextPage: encodeCursor(data.next_page_params) }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, errorKind: 'explorer-error', error: e instanceof Error ? e.message : 'Token transfer lookup failed.' }
  }
}

export async function getContractMetadata(input: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer', errorKind: 'invalid-input' as const, error: 'Provide a valid QMS address.' }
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
      verifiedAbi: data.is_verified && Array.isArray(data.abi) ? data.abi.slice(0, 300) : null,
      explorerUrl: explorerAddressUrl(address),
    }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer', address, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Contract metadata lookup failed.' }
  }
}


/** Token profile from QMSScan's indexed token registry; market price is intentionally excluded. */
export async function getTokenMetadata(input: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Provide a valid QMS token contract address.' }
  try {
    const data = await getJson(`/tokens/${address}`)
    const decimals = data.decimals != null && data.decimals !== '' && Number.isInteger(Number(data.decimals)) && Number(data.decimals) >= 0 && Number(data.decimals) <= 255 ? Number(data.decimals) : null
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, address, name: data.name ?? null, symbol: data.symbol ?? null, decimals, totalSupply: decimals !== null ? amount(data.total_supply, decimals) : null, tokenType: data.type ?? null, holdersCount: data.holders ?? data.holders_count ?? null, explorerUrl: `${QMS_TESTNET.explorerUrl}/token/${address}` }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Token metadata lookup failed.' }
  }
}

/** Top token holders from QMSScan's indexed holder table; this is not a live RPC enumeration. */
export async function getTokenHolders(input: string, cursor?: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Provide a valid QMS token contract address.' }
  try {
    const params = parseCursor(cursor)
    const query = params ? `?${new URLSearchParams(params)}` : ''
    const data = await getJson(`/tokens/${address}/holders${query}`)
    const items = (Array.isArray(data.items) ? data.items : []).slice(0, 50).map((holder: any) => ({
      address: holder.address?.hash ?? holder.address_hash?.hash ?? (typeof holder.address_hash === 'string' ? holder.address_hash : null),
      name: holder.address?.name ?? null,
      isContract: holder.address?.is_contract ?? null,
      isVerified: holder.address_hash?.is_verified ?? holder.address?.is_verified ?? null,
      rawBalance: holder.value ?? null,
    }))
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, address, items, nextPage: encodeCursor(data.next_page_params) }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Token holder lookup failed.' }
  }
}


/** Calculate partial-page token holder concentration using indexed holder balances and indexed token supply. */
export async function getTokenDistribution(input: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Provide a valid QMS token contract address.' }
  const [metadata, holders] = await Promise.all([getTokenMetadata(address), getTokenHolders(address)])
  if (!metadata.ok || !holders.ok) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: !metadata.ok ? metadata.error : holders.error }
  if (metadata.decimals == null || metadata.totalSupply == null) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: 'Token decimals or reported total supply are unavailable; concentration cannot be calculated safely.' }
  let supplyRaw: bigint
  try { supplyRaw = parseUnits(metadata.totalSupply, metadata.decimals) } catch { return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: 'Reported total supply could not be normalized safely.' } }
  if (supplyRaw <= 0n) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: 'Reported total supply is zero or invalid.' }
  const ranked = (holders.items ?? []).map((holder: any) => {
    let raw: bigint | null = null
    try { if (holder.rawBalance != null) raw = BigInt(holder.rawBalance) } catch { raw = null }
    return { address: holder.address, name: holder.name, rawBalance: holder.rawBalance, balance: raw == null ? null : formatUnits(raw, metadata.decimals!), sharePercent: raw == null ? null : Number((raw * 10000n) / supplyRaw) / 100, isContract: holder.isContract, isVerified: holder.isVerified }
  }).filter((holder: any) => holder.address).sort((a: any, b: any) => {
    const av = BigInt(a.rawBalance ?? '0'), bv = BigInt(b.rawBalance ?? '0')
    return av === bv ? 0 : av > bv ? -1 : 1
  })
  const concentration = (count: number) => {
    const sum = ranked.slice(0, count).reduce((total: bigint, holder: any) => total + BigInt(holder.rawBalance ?? '0'), 0n)
    return Number((sum * 10000n) / supplyRaw) / 100
  }
  return {
    ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, address,
    token: { name: metadata.name, symbol: metadata.symbol, decimals: metadata.decimals, reportedTotalSupply: metadata.totalSupply, reportedHolderCount: metadata.holdersCount, explorerUrl: metadata.explorerUrl },
    holderRecordsReturned: ranked.length, topHolders: ranked.slice(0, 20),
    concentration: { top10Percent: concentration(10), top20Percent: concentration(20), top50Percent: concentration(50), denominator: 'QMSScan reported total supply' },
    nextPageAvailable: Boolean(holders.nextPage),
    caveat: 'Concentration is calculated from the first indexed holder page and QMSScan-reported total supply. It is not a complete on-chain enumeration, proof of beneficial ownership, or evidence that addresses are controlled by the same entity. Percentages are rounded down to two decimal places.'
  }
}


/** Search the explorer-indexed ERC-20 token directory. This is not a canonical QMS protocol registry. */
export async function searchTokenDirectory(input: string) {
  const query = input.trim().replace(/\s+/g, ' ').slice(0, 80)
  const checkedAt = now()
  if (query.length < 2) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Enter at least two characters to search token names or symbols.' }
  try {
    const params = new URLSearchParams({ q: query, type: 'ERC-20', limit: '50' })
    const data = await getJson(`/tokens/?${params}`)
    const items = (Array.isArray(data.items) ? data.items : []).slice(0, 50).map((token: any) => ({
      name: token.name ?? null,
      symbol: token.symbol ?? null,
      address: token.address ?? token.address_hash ?? null,
      decimals: token.decimals != null && Number.isInteger(Number(token.decimals)) ? Number(token.decimals) : null,
      totalSupply: token.total_supply ?? null,
      reportedHolders: token.holders ?? token.holders_count ?? null,
      type: token.type ?? null,
      explorerUrl: token.address ? `${QMS_TESTNET.explorerUrl}/token/${token.address}` : null,
    }))
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, query, items, nextPage: encodeCursor(data.next_page_params) }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, query, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Token directory search failed.' }
  }
}


/** Search QMSScan's verified smart-contract directory. This is an explorer index, not an official project registry. */
export async function searchVerifiedContracts(input: string, cursor?: string) {
  const query = input.trim().replace(/\s+/g, ' ').slice(0, 80)
  const checkedAt = now()
  if (query.length < 2) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Enter at least two characters to search verified contract names.' }
  try {
    const params = new URLSearchParams({ q: query })
    const paging = parseCursor(cursor)
    if (paging) for (const [key, value] of Object.entries(paging)) params.set(key, value)
    const data = await getJson(`/smart-contracts?${params}`)
    const items = (Array.isArray(data.items) ? data.items : []).slice(0, 50).map((entry: any) => {
      const addressInfo = entry.address_hash ?? entry.address ?? {}
      const address = typeof addressInfo === 'string' ? addressInfo : addressInfo.hash ?? null
      const tags = Array.isArray(addressInfo.public_tags) ? addressInfo.public_tags.map((tag: any) => ({
        label: tag.label ?? null,
        displayName: tag.display_name ?? null,
        slug: tag.slug ?? null,
      })) : []
      return {
        address,
        name: addressInfo.name ?? entry.name ?? null,
        implementationName: addressInfo.implementation_name ?? null,
        compilerVersion: entry.compiler_version ?? null,
        language: entry.language ?? null,
        verifiedAt: entry.verified_at ?? null,
        publicTags: tags,
        explorerUrl: address ? explorerAddressUrl(address) : null,
      }
    })
    return { ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, query, items, nextPage: encodeCursor(data.next_page_params) }
  } catch (e) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, query, errorKind: 'explorer-error' as const, error: e instanceof Error ? e.message : 'Verified contract search failed.' }
  }
}

/**
 * Build an evidence-only relationship view for a public address.
 * Edges are observed indexed interactions, never inferred protocol ownership.
 */
export async function getContractRelationships(input: string) {
  const address = validAddress(input)
  const checkedAt = now()
  if (!address) return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, errorKind: 'invalid-input' as const, error: 'Provide a valid QMS address.' }
  const [metadata, activity, transfers] = await Promise.all([
    getContractMetadata(address),
    getAddressActivity(address),
    getAddressTokenTransfers(address),
  ])
  if (!metadata.ok && !activity.ok && !transfers.ok) {
    return { ok: false, checkedAt, source: 'QMSScan indexed explorer' as const, address, errorKind: 'explorer-error' as const, error: 'Contract metadata, transaction activity and token transfers could not be retrieved.' }
  }
  const edges = new Map<string, { address: string; transactionHashes: string[]; evidence: string[] }>()
  const add = (other: string | null | undefined, hash: string | null | undefined, evidence: string) => {
    if (!other || other.toLowerCase() === address.toLowerCase()) return
    const key = other.toLowerCase()
    const edge = edges.get(key) ?? { address: other, transactionHashes: [], evidence: [] }
    if (hash && !edge.transactionHashes.includes(hash)) edge.transactionHashes.push(hash)
    if (!edge.evidence.includes(evidence)) edge.evidence.push(evidence)
    edges.set(key, edge)
  }
  for (const tx of activity.items ?? []) {
    add(tx.from?.toLowerCase() === address.toLowerCase() ? tx.to : tx.from, tx.hash, 'QMSScan indexed transaction interaction')
  }
  for (const transfer of transfers.items ?? []) {
    add(transfer.from?.toLowerCase() === address.toLowerCase() ? transfer.to : transfer.from, transfer.transactionHash, `QMSScan indexed ERC-20 transfer ${transfer.symbol ?? ''}`.trim())
  }
  return {
    ok: true, checkedAt, source: 'QMSScan indexed explorer' as const, address,
    contract: metadata.ok ? { isVerified: metadata.isVerified, name: metadata.name, compilerVersion: metadata.compilerVersion, abiAvailable: metadata.abiAvailable, explorerUrl: metadata.explorerUrl } : null,
    relationships: [...edges.values()].slice(0, 100),
    evidenceStatus: { metadata: metadata.ok ? 'available' : 'unavailable', transactions: activity.ok ? 'available' : 'unavailable', tokenTransfers: transfers.ok ? 'available' : 'unavailable' },
    nextPageAvailable: Boolean(activity.nextPage || transfers.nextPage),
    caveat: 'These are observed indexed interactions only. They do not establish common ownership, protocol membership, dependency, or trust. Results cover the first indexed page of transactions and token transfers.'
  }
}
