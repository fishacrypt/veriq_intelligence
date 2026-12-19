import { tool } from 'ai'
import { z } from 'zod'
import { ECOSYSTEM } from '../src/lib/qms-knowledge.js'
import { MAX_BLOCKS, MIN_BLOCKS, getBlockInfo, getFinalityStatus, getNetworkStatus, getRecentBlocks, getTransactionInfo, getWalletInfo } from './qms.js'

/**
 * Read-only tools exposed to the model. Every tool reads the real QMS RPC; none can sign or send.
 * Inputs are re-validated inside the underlying functions, so a malformed model argument yields an
 * `invalid-input` result instead of an RPC call.
 */
export const veriqTools = {
  getNetworkStatus: tool({
    description:
      'Live QMS Testnet health: RPC connectivity, actual chain ID, latest block number and timestamp, and RPC latency. Use only when the user asks about CURRENT network state.',
    inputSchema: z.object({}),
    execute: async () => getNetworkStatus(),
  }),
  getRecentBlocks: tool({
    description: 'Recent QMS Testnet blocks (transactions and gas used per block). Use only for questions about current network activity.',
    inputSchema: z.object({
      count: z.number().int().min(MIN_BLOCKS).max(MAX_BLOCKS).default(10).describe('How many recent blocks to read'),
    }),
    execute: async ({ count }) => getRecentBlocks(count),
  }),
  getFinalityStatus: tool({
    description: 'Read live QMS Testnet latest, safe and finalized block heights using the RPC block tags. Do not infer finality from confirmation counts.',
    inputSchema: z.object({}),
    execute: async () => getFinalityStatus(),
  }),
  getBlockInfo: tool({
    description: 'Inspect a QMS Testnet block by its decimal block number or 0x-prefixed block hash, including whether it is at or below the RPC finalized block.',
    inputSchema: z.object({ identifier: z.string() }),
    execute: async ({ identifier }) => getBlockInfo(identifier),
  }),
  getWalletInfo: tool({
    description: 'Look up a PUBLIC wallet address on QMS Testnet: QMS balance, transaction count and whether it is a contract.',
    inputSchema: z.object({ address: z.string().describe('0x-prefixed public address copied from the user message') }),
    execute: async ({ address }) => getWalletInfo(address),
  }),
  getTransaction: tool({
    description: 'Inspect a QMS Testnet transaction by its public hash: status, sender, recipient, value, block, gas and fee.',
    inputSchema: z.object({ hash: z.string().describe('0x-prefixed 32-byte transaction hash copied from the user message') }),
    execute: async ({ hash }) => getTransactionInfo(hash),
  }),
  getEcosystem: tool({
    description: 'Registered QMS ecosystem projects and developer resources (explorer, faucet, RPC). Static registry, no RPC call.',
    inputSchema: z.object({}),
    execute: async () => ECOSYSTEM,
  }),
}

export type ToolName = keyof typeof veriqTools
