/**
 * Curated QMS ecosystem project catalog.
 *
 * Curated QMS ecosystem project records. QWAP is an official QMS ecosystem project.
 * On-chain contract mappings remain separately assessed from project/ecosystem status.
 */
export type QmsProject = {
  id: string
  name: string
  summary: string
  category: string
  network: 'QMS Testnet' | 'QMS Mainnet' | 'Not stated'
  sourceType: 'official_qms_ecosystem' | 'public_repository' | 'user_provided'
  sourceUrl: string
  repositoryUrl: string
  verification: 'official_qms_ecosystem' | 'repository_evidence' | 'user_provided'
  contractMapping: 'not_assessed'
  lastReviewed: string
}

export const QMS_PROJECTS: QmsProject[] = [
  {
    id: 'qwap',
    name: 'QWAP',
    summary: 'Native AMM DEX for swaps and liquidity provision (LP) on QMS Network.',
    category: 'DEX / AMM',
    network: 'QMS Testnet',
    sourceType: 'official_qms_ecosystem',
    sourceUrl: 'https://testnet.qwap.xyz',
    repositoryUrl: '',
    verification: 'official_qms_ecosystem',
    contractMapping: 'not_assessed',
    lastReviewed: '2026-12-21',
  },
  {
    id: 'qpouch',
    name: 'QPouch',
    summary: 'Community wallet for QMS Testnet, with multichain and post-quantum-ready wallet capabilities.',
    category: 'Wallet',
    network: 'QMS Testnet',
    sourceType: 'public_repository',
    sourceUrl: 'https://github.com/fishacrypt/QPouch',
    repositoryUrl: 'https://github.com/fishacrypt/QPouch',
    verification: 'repository_evidence',
    contractMapping: 'not_assessed',
    lastReviewed: '2026-12-21',
  },
  {
    id: 'qms-gas-station',
    name: 'QMS Gas Station',
    summary: 'Gas sponsorship infrastructure for QMS Testnet, including sponsor registry, vault, quota guard and relayer components.',
    category: 'Developer infrastructure',
    network: 'QMS Testnet',
    sourceType: 'public_repository',
    sourceUrl: 'https://github.com/fishacrypt/gas_station',
    repositoryUrl: 'https://github.com/fishacrypt/gas_station',
    verification: 'repository_evidence',
    contractMapping: 'not_assessed',
    lastReviewed: '2026-12-21',
  },
]

export function getEcosystemProjects(query = '') {
  const normalized = query.trim().toLowerCase()
  const projects = normalized
    ? QMS_PROJECTS.filter((project) =>
        [project.name, project.summary, project.category].some((value) => value.toLowerCase().includes(normalized)),
      )
    : QMS_PROJECTS

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    source: 'VeriQ curated QMS project catalog',
    sourceType: 'mixed_repository_and_user_provided_records',
    query: normalized || null,
    total: projects.length,
    projects,
    caveat: 'This is a VeriQ-curated project directory, not an exhaustive registry. QWAP is identified as an official QMS ecosystem project. For other entries, repository evidence or user-provided descriptions establish directory records only. Project/ecosystem status does not independently verify a specific contract deployment, security audit, or production status. Contract mappings are assessed separately.',
  }
}
