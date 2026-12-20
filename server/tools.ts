import { tool } from 'ai'
import { getAddressActivity, getAddressTokenTransfers, getContractMetadata, getTokenMetadata, getTokenHolders, searchTokenDirectory, searchVerifiedContracts, getContractRelationships, getTokenDistribution } from './explorer.js'
import { z } from 'zod'
import { ECOSYSTEM } from '../src/lib/qms-knowledge.js'
import { getEcosystemProjects } from '../src/lib/qms-projects.js'
import { MAX_BLOCKS, MIN_BLOCKS, getBlockInfo, getContractLogs, getFinalityStatus, getNetworkStatus, getRecentBlocks, getTokenBalance, getTransactionInfo, getWalletInfo, readContractFunction, decodeTransactionCall, decodeTransactionEvents } from './qms.js'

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
  getAddressActivity: tool({
    description: 'Read recent incoming and outgoing QMS address transactions from the indexed QMSScan explorer. This is indexed explorer data, not a direct RPC enumeration. Supports a returned pagination cursor.',
    inputSchema: z.object({ address: z.string(), cursor: z.string().max(2000).optional() }),
    execute: async ({ address, cursor }) => getAddressActivity(address, cursor),
  }),
  getAddressTokenTransfers: tool({
    description: 'Read ERC-20 token transfers for a public QMS address from QMSScan indexed explorer data. Supports a returned pagination cursor.',
    inputSchema: z.object({ address: z.string(), cursor: z.string().max(2000).optional() }),
    execute: async ({ address, cursor }) => getAddressTokenTransfers(address, cursor),
  }),
  getTokenMetadata: tool({
    description: 'Read indexed QMS token metadata: name, symbol, decimals, total supply and reported holder count. No market price.',
    inputSchema: z.object({ address: z.string() }),
    execute: async ({ address }) => getTokenMetadata(address),
  }),
  searchTokenDirectory: tool({
    description: 'Search QMSScan indexed ERC-20 token directory by token name or symbol. This is an explorer catalogue, not an official list of DeFi protocols.',
    inputSchema: z.object({ query: z.string().min(2).max(80) }),
    execute: async ({ query }) => searchTokenDirectory(query),
  }),
  getTokenDistribution: tool({
    description: 'Calculate QMSScan-indexed top-holder token concentration from reported total supply and indexed holder balances. Partial first page only; not beneficial ownership. Use only with a token contract address.',
    inputSchema: z.object({ address: z.string() }),
    execute: async ({ address }) => getTokenDistribution(address),
  }),
  getTokenHolders: tool({
    description: 'Read the largest reported holders of a QMS token from QMSScan indexed holder data. This is not a complete on-chain proof of beneficial ownership; supports a pagination cursor.',
    inputSchema: z.object({ address: z.string(), cursor: z.string().max(2000).optional() }),
    execute: async ({ address, cursor }) => getTokenHolders(address, cursor),
  }),
  searchVerifiedContracts: tool({
    description: 'Search QMSScan indexed verified smart contracts by contract name or query. Results are verified explorer records, not an official QMS project or protocol registry. Supports pagination.',
    inputSchema: z.object({ query: z.string().min(2).max(80), cursor: z.string().max(2000).optional() }),
    execute: async ({ query, cursor }) => searchVerifiedContracts(query, cursor),
  }),
  getContractRelationships: tool({
    description: 'Build an evidence-only relationship view for a public QMS address using QMSScan indexed transactions and token transfers. Reports observed counterparties and transaction hashes only; does not infer ownership or protocol membership.',
    inputSchema: z.object({ address: z.string() }),
    execute: async ({ address }) => getContractRelationships(address),
  }),
  getContractMetadata: tool({
    description: 'Look up verified smart-contract metadata on QMSScan for a public QMS address. Use alongside direct RPC contract detection.',
    inputSchema: z.object({ address: z.string() }),
    execute: async ({ address }) => getContractMetadata(address),
  }),
  getTransaction: tool({
    description: 'Inspect a QMS Testnet transaction by its public hash: status, sender, recipient, value, block, gas and fee.',
    inputSchema: z.object({ hash: z.string().describe('0x-prefixed 32-byte transaction hash copied from the user message') }),
    execute: async ({ hash }) => getTransactionInfo(hash),
  }),
  getTokenBalance: tool({
    description: 'Read an ERC-20 token balance on QMS Testnet using the token contract and public owner address. Returns token symbol, decimals and formatted balance.',
    inputSchema: z.object({ tokenAddress: z.string(), ownerAddress: z.string() }),
    execute: async ({ tokenAddress, ownerAddress }) => getTokenBalance(tokenAddress, ownerAddress),
  }),
  readContract: tool({
    description: 'Call a smart contract function on QMS Testnet. Only view or pure ABI functions are accepted; this tool cannot change chain state.',
    inputSchema: z.object({
      address: z.string(),
      abi: z.array(z.string()).min(1).max(30).describe('Human-readable ABI entries, including the exact view/pure function signature'),
      functionName: z.string(),
      args: z.array(z.unknown()).max(20).default([]),
    }),
    execute: async ({ address, abi, functionName, args }) => readContractFunction(address, abi, functionName, args),
  }),
  getContractLogs: tool({
    description: 'Read raw event logs emitted by a QMS contract over a bounded block range of at most 2,000 blocks.',
    inputSchema: z.object({ address: z.string(), fromBlock: z.number().int().nonnegative(), toBlock: z.number().int().nonnegative() }),
    execute: async ({ address, fromBlock, toBlock }) => getContractLogs(address, fromBlock, toBlock),
  }),
  decodeTransactionCall: tool({
    description: 'Decode a transaction call input using a supplied human-readable ABI. Requires the transaction hash and ABI.',
    inputSchema: z.object({ hash: z.string(), abi: z.array(z.string()).min(1).max(30) }),
    execute: async ({ hash, abi }) => decodeTransactionCall(hash, abi),
  }),
  decodeTransactionEvents: tool({
    description: 'Decode receipt event logs for a QMS transaction using a supplied human-readable ABI. Requires transaction hash and ABI.',
    inputSchema: z.object({ hash: z.string(), abi: z.array(z.string()).min(1).max(30) }),
    execute: async ({ hash, abi }) => decodeTransactionEvents(hash, abi),
  }),
  getEcosystemProjects: tool({
    description: 'Search or list VeriQ curated QMS ecosystem project records. Each entry links to public repository evidence; this is not an official QMS registry and does not imply QMS endorsement or verified deployment.',
    inputSchema: z.object({ query: z.string().max(80).optional() }),
    execute: async ({ query }) => getEcosystemProjects(query ?? ''),
  }),
  getEcosystem: tool({
    description: 'Registered QMS ecosystem projects and developer resources (explorer, faucet, RPC). Static registry, no RPC call.',
    inputSchema: z.object({}),
    execute: async () => ECOSYSTEM,
  }),
}

export type ToolName = keyof typeof veriqTools
