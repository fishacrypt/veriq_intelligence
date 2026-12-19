import { BaseError, BlockNotFoundError, TransactionNotFoundError, TransactionReceiptNotFoundError, createPublicClient, formatEther, formatGwei, getAddress, http, isAddress, isHash } from 'viem'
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
  try {
    const [head, safe, finalized] = await Promise.all([
      probe.getBlockNumber(),
      client.getBlock({ blockTag: 'safe' }),
      client.getBlock({ blockTag: 'finalized' }),
    ])
    const safeBlock = Number(safe.number)
    const finalizedBlock = Number(finalized.number)
    return {
      ok: true, checkedAt, latestBlock: Number(head), safeBlock, finalizedBlock,
      blocksUntilFinality: Math.max(0, Number(head) - finalizedBlock),
    }
  } catch (e) {
    return { ok: false, checkedAt, errorKind: 'rpc-error', error: `Finality tags could not be read from QMS RPC: ${errMsg(e)}` }
  }
}

export const getFinalityStatus = (): Promise<FinalityStatus> =>
  finalityMemo('finality', () => timed('getFinalityStatus', fetchFinality, (r) => ({ rpcOk: r.ok, finalizedBlock: r.finalizedBlock })))

export async function getBlockInfo(identifier: string): Promise<BlockInfo> {
  const value = typeof identifier === 'string' ? identifier.trim() : ''
  const isNumber = /^\\d{1,16}$/.test(value)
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
        }
      } catch (e) {
        return { ok: false, errorKind: 'rpc-error', hash: txHash, checkedAt: now(), error: `RPC error, transaction could not be read: ${errMsg(e)}` }
      }
    },
    (r) => ({ rpcOk: r.ok, found: r.found }),
  )
}
