import { BaseError, BlockNotFoundError, TransactionNotFoundError, TransactionReceiptNotFoundError, createPublicClient, decodeEventLog, decodeFunctionData, formatEther, formatGwei, formatUnits, getAddress, http, isAddress, isHash, parseAbi } from 'viem'
import { QMS_TESTNET, explorerAddressUrl, explorerBlockUrl, explorerTxUrl, qmsTestnet } from '../src/lib/qms-network.js'
import type { BlockInfo, BlockSummary, FinalityStatus, NetworkStatus, RecentBlocks, TransactionInfo, WalletInfo } from '../src/lib/qms-types.js'
import { timed } from './metrics.js'

/**
 * Read-only QMS Testnet access. Everything returned here comes from an actual RPC response.
 * Conventions used by every function:
 *   ok:false + errorKind 'invalid-input'  -> the caller's input was rejected before any RPC call
 *   ok:false + errorKind 'rpc-error'      -> the RPC failed or timed out; NOTHING is known about the data
 *   ok:true + found:false                 -> the RPC answered and the object does not exist
 *   ok:true + a value of "0"              -> a genuine zero returned by the chain
 */

// Latency probes must be honest: no retries (a retry would hide a slow first attempt).
const probe = createPublicClient({ chain: qmsTestnet, transport: http(QMS_TESTNET.rpcUrl, { timeout: 5_000, retryCount: 0 }) })
// Data reads may retry once on transient failures.
const client = createPublicClient({ chain: qmsTestnet, transport: http(QMS_TESTNET.rpcUrl, { timeout: 8_000, retryCount: 1, retryDelay: 250 }) })

const now = () => new Date().toISOString()
export const MAX_BLOCKS = 50
export const MIN_BLOCKS = 2
const BLOCK_CONCURRENCY = 6

function errMsg(e: unknown): string {
  const msg = e instanceof BaseError ? e.shortMessage : e instanceof Error ? e.message : String(e)
  return msg.split('\n')[0].slice(0, 200)
}

const hasError = (e: unknown, cls: new (...a: never[]) => Error) => e instanceof BaseError && Boolean(e.walk((x) => x instanceof cls))

/** Run `fn` over `items` with at most `limit` in flight. Never rejects: returns settled results in order. */
async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array<PromiseSettledResult<R>>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      try {
        out[i] = { status: 'fulfilled', value: await fn(items[i]) }
      } catch (reason) {
        out[i] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/** Coalesce identical concurrent requests and reuse a result for a few seconds. */
function memo<K, V>(ttlMs: number) {
  const m = new Map<K, { at: number; p: Promise<V> }>()
  return (key: K, load: () => Promise<V>): Promise<V> => {
    const hit = m.get(key)
    if (hit && Date.now() - hit.at < ttlMs) return hit.p
    const p = load()
    m.set(key, { at: Date.now(), p })
    if (m.size > 64) for (const [k, v] of m) if (Date.now() - v.at >= ttlMs) m.delete(k)
    return p
  }
}

// ---------------------------------------------------------------------------------------------
// Network status
// ---------------------------------------------------------------------------------------------
const statusMemo = memo<'status', NetworkStatus>(3_000)

async function fetchStatus(): Promise<NetworkStatus> {
  const base = { checkedAt: now(), rpcUrl: QMS_TESTNET.rpcUrl, expectedChainId: QMS_TESTNET.chainId }
  try {
    const t0 = performance.now()
    // Raw request bypasses viem's block-number cache so the latency is a real round trip.
    const head = Number(BigInt(await probe.request({ method: 'eth_blockNumber' })))
    const latencyMs = Math.round(performance.now() - t0)
    const [chain, block] = await Promise.allSettled([probe.getChainId(), probe.getBlock({ blockNumber: BigInt(head) })])
    if (chain.status === 'rejected') {
      return { ...base, ok: false, error: `RPC answered eth_blockNumber but the chain ID could not be verified: ${errMsg(chain.reason)}` }
    }
    const warnings: string[] = []
    let ts: number | undefined
    let txCount: number | undefined
    if (block.status === 'fulfilled') {
      ts = Number(block.value.timestamp)
      txCount = block.value.transactions.length
    } else warnings.push(`Latest block details unavailable: ${errMsg(block.reason)}`)
    return {
      ...base,
      ok: true,
      latencyMs,
      chainId: chain.value,
      chainIdMatches: chain.value === QMS_TESTNET.chainId,
      latestBlock: head,
      latestBlockTimestamp: ts !== undefined ? new Date(ts * 1000).toISOString() : undefined,
      latestBlockAgeSeconds: ts !== undefined ? Math.max(0, Math.round(Date.now() / 1000 - ts)) : undefined,
      latestBlockTxCount: txCount,
      ...(warnings.length ? { warnings } : {}),
    }
  } catch (e) {
    return { ...base, ok: false, error: `RPC unreachable: ${errMsg(e)}` }
  }
}

export const getNetworkStatus = (): Promise<NetworkStatus> =>
  statusMemo('status', () => timed('getNetworkStatus', fetchStatus, (r) => ({ rpcOk: r.ok, latencyMs: r.latencyMs })))

// ---------------------------------------------------------------------------------------------
// Recent blocks
// ---------------------------------------------------------------------------------------------
/** Blocks other than the newest are treated as immutable and cached to avoid re-reading them every poll. */
const blockCache = new Map<number, BlockSummary>()
const blocksMemo = memo<number, RecentBlocks>(3_000)

async function fetchBlocks(n: number): Promise<RecentBlocks> {
  try {
    const head = Number(BigInt(await probe.request({ method: 'eth_blockNumber' })))
    const first = Math.max(0, head - n + 1)
    const numbers = Array.from({ length: head - first + 1 }, (_, i) => first + i)
    const missing = numbers.filter((b) => !blockCache.has(b))
    const settled = await pool(missing, BLOCK_CONCURRENCY, async (b) => {
      const blk = await client.getBlock({ blockNumber: BigInt(b) })
      const s: BlockSummary = { number: Number(blk.number), timestamp: Number(blk.timestamp), txCount: blk.transactions.length, gasUsed: Number(blk.gasUsed), gasLimit: Number(blk.gasLimit) }
      if (b < head) blockCache.set(b, s)
      return s
    })
    const fresh = new Map<number, BlockSummary>()
    let failed = 0
    settled.forEach((r, i) => (r.status === 'fulfilled' ? fresh.set(missing[i], r.value) : failed++))
    const blocks = numbers.map((b) => blockCache.get(b) ?? fresh.get(b)).filter((b): b is BlockSummary => b !== undefined)
    if (blockCache.size > 400) for (const k of [...blockCache.keys()].sort((a, b) => a - b).slice(0, blockCache.size - 400)) blockCache.delete(k)
    if (blocks.length === 0) return { ok: false, errorKind: 'rpc-error', checkedAt: now(), blocks: [], error: 'Could not read any recent blocks from the RPC.' }
    return { ok: true, checkedAt: now(), blocks, ...(failed ? { warnings: [`${failed} of ${numbers.length} blocks could not be read and are omitted.`] } : {}) }
  } catch (e) {
    return { ok: false, errorKind: 'rpc-error', checkedAt: now(), blocks: [], error: `Could not read blocks: ${errMsg(e)}` }
  }
}

export function getRecentBlocks(count = 20): Promise<RecentBlocks> {
  if (!Number.isInteger(count) || count < MIN_BLOCKS || count > MAX_BLOCKS) {
    return Promise.resolve({ ok: false, errorKind: 'invalid-input', checkedAt: now(), blocks: [], error: `count must be an integer between ${MIN_BLOCKS} and ${MAX_BLOCKS}.` })
  }
  return blocksMemo(count, () => timed('getRecentBlocks', () => fetchBlocks(count), (r) => ({ rpcOk: r.ok, blocks: r.blocks.length, count })))
}


// ---------------------------------------------------------------------------------------------
// Finality and individual block inspection
// ---------------------------------------------------------------------------------------------
const finalityMemo = memo<'finality', FinalityStatus>(3_000)

async function readFinalizedNumber(): Promise<number> {
  const block = await client.getBlock({ blockTag: 'finalized' })
  return Number(block.number)
}

async function fetchFinality(): Promise<FinalityStatus> {
  const checkedAt = now()
  const [headResult, safeResult, finalizedResult] = await Promise.allSettled([
    probe.getBlockNumber(),
    client.getBlock({ blockTag: 'safe' }),
    client.getBlock({ blockTag: 'finalized' }),
  ])
  const latestBlock = headResult.status === 'fulfilled' ? Number(headResult.value) : undefined
  const safeBlock = safeResult.status === 'fulfilled' ? Number(safeResult.value.number) : undefined
  const finalizedBlock = finalizedResult.status === 'fulfilled' ? Number(finalizedResult.value.number) : undefined
  const warnings = [
    ...(headResult.status === 'rejected' ? [`latest: ${errMsg(headResult.reason)}`] : []),
    ...(safeResult.status === 'rejected' ? [`safe: ${errMsg(safeResult.reason)}`] : []),
    ...(finalizedResult.status === 'rejected' ? [`finalized: ${errMsg(finalizedResult.reason)}`] : []),
  ]
  if (latestBlock === undefined && safeBlock === undefined && finalizedBlock === undefined) {
    return { ok: false, checkedAt, errorKind: 'rpc-error', error: `All QMS finality reads failed: ${warnings.join('; ')}` }
  }
  return {
    ok: true, checkedAt,
    ...(latestBlock !== undefined ? { latestBlock } : {}),
    ...(safeBlock !== undefined ? { safeBlock } : {}),
    ...(finalizedBlock !== undefined ? { finalizedBlock } : {}),
    ...(latestBlock !== undefined && finalizedBlock !== undefined
      ? { blocksUntilFinality: Math.max(0, latestBlock - finalizedBlock) }
      : {}),
    ...(warnings.length ? { warnings } : {}),
  }
}

export const getFinalityStatus = (): Promise<FinalityStatus> =>
  finalityMemo('finality', () => timed('getFinalityStatus', fetchFinality, (r) => ({ rpcOk: r.ok, finalizedBlock: r.finalizedBlock })))

export async function getBlockInfo(identifier: string): Promise<BlockInfo> {
  const value = typeof identifier === 'string' ? identifier.trim() : ''
  const isNumber = /^\d{1,16}$/.test(value)
  const isBlockHash = isHash(value)
  if (!isNumber && !isBlockHash) {
    return { ok: false, errorKind: 'invalid-input', checkedAt: now(), error: 'Provide a block number or a 0x-prefixed 32-byte block hash.' }
  }
  try {
    const block = isNumber
      ? await client.getBlock({ blockNumber: BigInt(value) })
      : await client.getBlock({ blockHash: value as `0x${string}` })
    const finalizedBlock = await readFinalizedNumber().catch(() => undefined)
    const number = Number(block.number)
    return {
      ok: true, found: true, checkedAt: now(), number, hash: block.hash ?? undefined,
      parentHash: block.parentHash, timestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
      txCount: block.transactions.length, gasUsed: block.gasUsed.toString(), gasLimit: block.gasLimit.toString(),
      finality: finalizedBlock === undefined ? 'unknown' : number <= finalizedBlock ? 'finalized' : 'unfinalized',
      ...(finalizedBlock !== undefined ? { finalizedBlock } : {}),
      explorerUrl: explorerBlockUrl(number),
    }
  } catch (e) {
    if (hasError(e, BlockNotFoundError)) {
      return { ok: true, found: false, checkedAt: now(), explorerUrl: isNumber ? explorerBlockUrl(value) : undefined }
    }
    return { ok: false, errorKind: 'rpc-error', checkedAt: now(), error: `Block lookup failed: ${errMsg(e)}` }
  }
}

// ---------------------------------------------------------------------------------------------
// Additional read-only contract and transaction intelligence
// ---------------------------------------------------------------------------------------------
const erc20Abi = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
])

function jsonSafe(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (Array.isArray(value)) return value.map(jsonSafe)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, jsonSafe(item)]))
  }
  return value
}

export interface TokenBalanceInfo {
  ok: boolean; checkedAt: string; token?: string; owner?: string; symbol?: string
  decimals?: number; balance?: string; rawBalance?: string; explorerUrl?: string
  errorKind?: 'invalid-input' | 'rpc-error'; error?: string
}

export async function getTokenBalance(tokenAddress: string, ownerAddress: string): Promise<TokenBalanceInfo> {
  const checkedAt = now()
  if (!isAddress(tokenAddress) || !isAddress(ownerAddress)) {
    return { ok: false, checkedAt, errorKind: 'invalid-input', error: 'Provide valid token and owner addresses.' }
  }
  const token = getAddress(tokenAddress), owner = getAddress(ownerAddress)
  try {
    const [raw, decimals, symbol] = await Promise.all([
      client.readContract({ address: token, abi: erc20Abi, functionName: 'balanceOf', args: [owner] }),
      client.readContract({ address: token, abi: erc20Abi, functionName: 'decimals' }),
      client.readContract({ address: token, abi: erc20Abi, functionName: 'symbol' }),
    ])
    return { ok: true, checkedAt, token, owner, symbol, decimals, rawBalance: raw.toString(), balance: formatUnits(raw, decimals), explorerUrl: explorerAddressUrl(token) }
  } catch (e) {
    return { ok: false, checkedAt, token, owner, errorKind: 'rpc-error', error: `ERC-20 balance read failed: ${errMsg(e)}` }
  }
}

export interface ContractReadInfo {
  ok: boolean; checkedAt: string; address?: string; functionName?: string; result?: unknown
  errorKind?: 'invalid-input' | 'rpc-error'; error?: string
}

export async function readContractFunction(address: string, abiItems: string[], functionName: string, args: unknown[] = []): Promise<ContractReadInfo> {
  const checkedAt = now()
  if (!isAddress(address) || !Array.isArray(abiItems) || abiItems.length < 1 || abiItems.length > 30 || typeof functionName !== 'string' || functionName.length > 100 || !Array.isArray(args) || args.length > 20) {
    return { ok: false, checkedAt, errorKind: 'invalid-input', error: 'Provide a valid contract address, up to 30 human-readable ABI entries, a function name and up to 20 arguments.' }
  }
  try {
    const abi = parseAbi(abiItems)
    const fn = abi.find((item) => item.type === 'function' && item.name === functionName && (item.stateMutability === 'view' || item.stateMutability === 'pure'))
    if (!fn) return { ok: false, checkedAt, errorKind: 'invalid-input', error: 'Only functions explicitly declared view or pure in the supplied ABI can be called.' }
    const result = await client.readContract({ address: getAddress(address), abi, functionName: functionName as never, args: args as never })
    return { ok: true, checkedAt, address: getAddress(address), functionName, result: jsonSafe(result) }
  } catch (e) {
    return { ok: false, checkedAt, address, functionName, errorKind: 'rpc-error', error: `Read-only contract call failed: ${errMsg(e)}` }
  }
}

export interface ContractLogsInfo {
  ok: boolean; checkedAt: string; address?: string; fromBlock?: number; toBlock?: number
  logs?: { blockNumber: string | null; transactionHash: string | null; logIndex: number | null; topics: string[]; data: string }[]
  errorKind?: 'invalid-input' | 'rpc-error'; error?: string
}

export async function getContractLogs(address: string, fromBlock: number, toBlock: number): Promise<ContractLogsInfo> {
  const checkedAt = now()
  if (!isAddress(address) || !Number.isSafeInteger(fromBlock) || !Number.isSafeInteger(toBlock) || fromBlock < 0 || toBlock < fromBlock || toBlock - fromBlock > 2_000) {
    return { ok: false, checkedAt, errorKind: 'invalid-input', error: 'Provide a valid contract address and a block range no wider than 2,000 blocks.' }
  }
  try {
    const logs = await client.getLogs({ address: getAddress(address), fromBlock: BigInt(fromBlock), toBlock: BigInt(toBlock) })
    return {
      ok: true, checkedAt, address: getAddress(address), fromBlock, toBlock,
      logs: logs.slice(0, 500).map((entry) => ({
        blockNumber: entry.blockNumber?.toString() ?? null,
        transactionHash: entry.transactionHash ?? null,
        logIndex: entry.logIndex ?? null,
        topics: [...entry.topics],
        data: entry.data,
      })),
    }
  } catch (e) {
    return { ok: false, checkedAt, address, fromBlock, toBlock, errorKind: 'rpc-error', error: `Contract event query failed: ${errMsg(e)}` }
  }
}

export async function decodeTransactionCall(hash: string, abiItems: string[]) {
  const tx = await getTransactionInfo(hash)
  if (!tx.ok || !tx.found || !tx.inputData || tx.inputData === '0x') return { ok: tx.ok, found: tx.found, error: tx.error ?? 'No contract call input data is available.', explorerUrl: tx.explorerUrl }
  try {
    const abi = parseAbi(abiItems)
    const decoded = decodeFunctionData({ abi, data: tx.inputData as `0x${string}` })
    return { ok: true, hash, functionName: decoded.functionName, args: jsonSafe(decoded.args), selector: tx.methodSelector, explorerUrl: tx.explorerUrl }
  } catch (e) {
    return { ok: false, hash, error: `Could not decode the call with the supplied ABI: ${errMsg(e)}`, methodSelector: tx.methodSelector, explorerUrl: tx.explorerUrl }
  }
}

export async function decodeTransactionEvents(hash: string, abiItems: string[]) {
  const tx = await getTransactionInfo(hash)
  if (!tx.ok || !tx.found) return { ok: tx.ok, found: tx.found, error: tx.error ?? 'Transaction not found.', explorerUrl: tx.explorerUrl }
  try {
    const abi = parseAbi(abiItems)
    const logs = tx.logs ?? []
    const decoded = logs.flatMap((entry) => {
      try {
        const event = decodeEventLog({ abi, topics: entry.topics as [`0x${string}`, ...`0x${string}`[]], data: entry.data as `0x${string}`, strict: false })
        return [{ address: entry.address, eventName: event.eventName, args: jsonSafe(event.args), logIndex: entry.logIndex }]
      } catch { return [] }
    })
    return { ok: true, hash, decodedEvents: decoded, unmatchedLogs: logs.length - decoded.length, explorerUrl: tx.explorerUrl }
  } catch (e) {
    return { ok: false, hash, error: `Could not decode transaction events with the supplied ABI: ${errMsg(e)}`, explorerUrl: tx.explorerUrl }
  }
}

// ---------------------------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------------------------
export const looksLikeAddress = (v: string) => /^0x[a-fA-F0-9]{40}$/.test(v)

export function getWalletInfo(address: string): Promise<WalletInfo> {
  const input = typeof address === 'string' ? address.trim() : ''
  if (!looksLikeAddress(input)) {
    return Promise.resolve({ ok: false, errorKind: 'invalid-input', checkedAt: now(), error: 'Not a valid 0x address (expected 0x followed by 40 hex characters).' })
  }
  // Mixed-case input must carry a valid EIP-55 checksum; all-lower or all-upper is accepted.
  if (!isAddress(input)) {
    return Promise.resolve({ ok: false, errorKind: 'invalid-input', checkedAt: now(), error: 'Address checksum is invalid. Check for typos, or paste it in lower case.' })
  }
  const addr = getAddress(input)
  return timed(
    'getWalletInfo',
    async (): Promise<WalletInfo> => {
      try {
        const [balance, txCount, code] = await Promise.all([
          client.getBalance({ address: addr, blockTag: 'latest' }),
          client.getTransactionCount({ address: addr, blockTag: 'latest' }),
          client.getCode({ address: addr, blockTag: 'latest' }),
        ])
        return {
          ok: true,
          checkedAt: now(),
          address: addr,
          balance: formatEther(balance),
          balanceWei: balance.toString(),
          symbol: QMS_TESTNET.currency.symbol,
          transactionCount: txCount,
          kind: code && code !== '0x' ? 'contract' : 'externally-owned-account',
          explorerUrl: explorerAddressUrl(addr),
        }
      } catch (e) {
        return { ok: false, errorKind: 'rpc-error', checkedAt: now(), address: addr, error: `RPC error, balance could not be read: ${errMsg(e)}` }
      }
    },
    (r) => ({ rpcOk: r.ok }),
  )
}

// ---------------------------------------------------------------------------------------------
// Transaction
// ---------------------------------------------------------------------------------------------
export const looksLikeHash = (v: string) => /^0x[a-fA-F0-9]{64}$/.test(v)

export function getTransactionInfo(hash: string): Promise<TransactionInfo> {
  const h = typeof hash === 'string' ? hash.trim() : ''
  if (!looksLikeHash(h) || !isHash(h)) {
    return Promise.resolve({ ok: false, errorKind: 'invalid-input', checkedAt: now(), error: 'Not a valid transaction hash (expected 0x followed by 64 hex characters).' })
  }
  const txHash = h as `0x${string}`
  return timed(
    'getTransaction',
    async (): Promise<TransactionInfo> => {
      try {
        const tx = await client.getTransaction({ hash: txHash }).catch((e: unknown) => {
          if (hasError(e, TransactionNotFoundError)) return null
          throw e
        })
        if (!tx) return { ok: true, found: false, hash: txHash, checkedAt: now(), explorerUrl: explorerTxUrl(txHash) }

        const mined = tx.blockNumber !== null && tx.blockNumber !== undefined
        const hasInput = Boolean(tx.input) && tx.input !== '0x'
        const kind = tx.to === null ? 'contract-deployment' : hasInput ? 'contract-call' : 'native-transfer'
        const common = {
          ok: true as const,
          found: true,
          hash: txHash,
          checkedAt: now(),
          kind,
          from: tx.from,
          to: tx.to,
          value: formatEther(tx.value),
          methodSelector: hasInput ? tx.input.slice(0, 10) : null,
          inputData: tx.input,
          nonce: tx.nonce,
          explorerUrl: explorerTxUrl(txHash),
        } satisfies TransactionInfo

        // A transaction without a block number is pending. It has no receipt, fee or confirmation to report.
        if (!mined) return { ...common, status: 'pending' }

        const receipt = await client.getTransactionReceipt({ hash: txHash }).catch((e: unknown) => {
          if (hasError(e, TransactionReceiptNotFoundError)) return null
          throw e
        })
        let blockTimestamp: string | undefined
        try {
          const b = await client.getBlock({ blockNumber: tx.blockNumber as bigint })
          blockTimestamp = new Date(Number(b.timestamp) * 1000).toISOString()
        } catch {
          blockTimestamp = undefined // timestamp is optional; do not fail the lookup over it
        }
        // Included in a block but no receipt returned (node lag): outcome is genuinely unknown, not "success".
        if (!receipt) return { ...common, status: 'unknown', blockNumber: Number(tx.blockNumber), blockTimestamp }

        const finalizedBlock = await readFinalizedNumber().catch(() => undefined)
        const price = receipt.effectiveGasPrice
        return {
          ...common,
          status: receipt.status,
          contractAddress: receipt.contractAddress ?? null,
          blockNumber: Number(receipt.blockNumber),
          blockTimestamp,
          finality: finalizedBlock === undefined ? 'unknown' : Number(receipt.blockNumber) <= finalizedBlock ? 'finalized' : 'unfinalized',
          ...(finalizedBlock !== undefined ? { finalizedBlock } : {}),
          gasUsed: receipt.gasUsed.toString(),
          // Fee and gas price come only from the receipt (actual execution), never from the unsigned request.
          gasPriceGwei: price !== undefined ? formatGwei(price) : undefined,
          fee: price !== undefined ? formatEther(receipt.gasUsed * price) : undefined,
          logCount: receipt.logs.length,
          logs: receipt.logs.map((entry) => ({ address: entry.address, topics: [...entry.topics], data: entry.data, logIndex: entry.logIndex })),
        }
      } catch (e) {
        return { ok: false, errorKind: 'rpc-error', hash: txHash, checkedAt: now(), error: `RPC error, transaction could not be read: ${errMsg(e)}` }
      }
    },
    (r) => ({ rpcOk: r.ok, found: r.found }),
  )
}
