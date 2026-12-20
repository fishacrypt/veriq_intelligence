/**
 * Curated QMS ecosystem project catalog.
 *
 * Entries here are developer/repository-sourced community records, not an official QMS registry.
 * On-chain relationships are deliberately marked unassessed until independently verified.
 */
export type QmsProject = {
  id: string
  name: string
  summary: string
  category: string
  network: 'QMS Testnet' | 'QMS Mainnet' | 'Not stated'
  sourceType: 'public_repository' | 'user_provided'
  sourceUrl: string
  repositoryUrl: string
  verification: 'repository_evidence' | 'user_provided'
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
    sourceType: 'user_provided',
    sourceUrl: 'https://x.com/QMSNetwork',
    repositoryUrl: '',
    verification: 'user_provided',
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
    caveat: 'This is not an official or exhaustive QMS project registry. Repository evidence or user-provided descriptions establish directory records only, not QMS endorsement, security review, production status, or verified on-chain deployment. Contract mappings are not assessed.',
  }
}
