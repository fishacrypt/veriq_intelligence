import { defineChain } from 'viem'

/** Single source of truth for QMS Testnet. Shared by the server and the UI. */
export const QMS_TESTNET = {
  name: 'QMS Testnet',
  chainId: 19480,
  rpcUrl: 'https://rpc.testnet.qms.finance',
  explorerUrl: 'https://testnet.qmsscan.io',
  faucetUrl: 'https://faucet.testnet.qms.finance',
  currency: { name: 'QMS', symbol: 'QMS', decimals: 18 },
} as const

export const qmsTestnet = defineChain({
  id: QMS_TESTNET.chainId,
  name: QMS_TESTNET.name,
  nativeCurrency: QMS_TESTNET.currency,
  rpcUrls: { default: { http: [QMS_TESTNET.rpcUrl] } },
  blockExplorers: { default: { name: 'QMSScan', url: QMS_TESTNET.explorerUrl } },
  testnet: true,
})

export const explorerAddressUrl = (address: string) => `${QMS_TESTNET.explorerUrl}/address/${address}`
export const explorerTxUrl = (hash: string) => `${QMS_TESTNET.explorerUrl}/tx/${hash}`
export const explorerBlockUrl = (n: number | string) => `${QMS_TESTNET.explorerUrl}/block/${n}`
