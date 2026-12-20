/**
 * Conservative, deterministic intent detection for the latest user message.
 *
 *   live    -> the answer depends on current chain data. VeriQ fetches it first (no guessing, no extra model step).
 *   static  -> answerable from the confirmed QMS facts in the system prompt. No RPC call, no tools.
 *   unknown -> unclear. The model may call read-only tools itself (capped to a few steps).
 *
 * When in doubt the classifier prefers `unknown` over `static`, so accuracy never loses to speed.
 */

export interface Intent {
  kind: 'live' | 'static' | 'unknown'
  hashes: string[]
  addresses: string[]
  /** 0x-prefixed hex that is neither a 40-hex address nor a 64-hex hash. */
  malformed: string[]
  network: boolean
  activity: boolean
  addressActivity: boolean
  tokenActivity: boolean
  tokenMetadata: boolean
  tokenHolders: boolean
  tokenDistribution: boolean
  tokenDirectory: boolean
  contractDirectory: boolean
  contractMetadata: boolean
  contractRelationships: boolean
  projectDirectory: boolean
  finality: boolean
  blockIdentifier: string | null
  blockCount: number
  secret: boolean
}

const MAX_IDS = 2
const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.toLowerCase()))].slice(0, MAX_IDS)

// Negative lookahead stops a 40-hex match from being carved out of a 64-hex hash.
const HASH_RE = /\b0x[a-fA-F0-9]{64}(?![a-fA-F0-9])/g
const ADDR_RE = /\b0x[a-fA-F0-9]{40}(?![a-fA-F0-9])/g
const HEXISH_RE = /\b0x[a-fA-F0-9]{8,}/g

const SECRET_KEYWORDS = /(private\s*key|secret\s*key|seed\s*(phrase|words)|recovery\s*phrase|secret\s*recovery|mnemonic|wallet\s*password|keystore|passphrase|api\s*key)/i
const WORD_LIST = /(?:\b[a-z]{3,8}\b[\s,]+){11,23}\b[a-z]{3,8}\b/
const HEX64_ANY = /\b(?:0x)?[a-fA-F0-9]{64}\b/
const BARE_HEX64 = /^\s*[a-fA-F0-9]{64}\s*$/

/** Heuristic only: errs toward withholding. A real tx hash on its own (0x + 64 hex) is NOT treated as a secret. */
export function detectSecret(text: string): boolean {
  if (BARE_HEX64.test(text)) return true // 64 hex without 0x is how private keys are exported; tx hashes are given with 0x
  return SECRET_KEYWORDS.test(text) && (WORD_LIST.test(text) || HEX64_ANY.test(text))
}

const NET_CORE = /\b(network|testnet|chain|rpc|node|qms)\b/
const LIVE_WORDS = /\b(status|online|offline|down|up|healthy|health|working|reachable|connected|latency|slow|fast|syncing|sync|alive|running|right now|currently|at the moment|live|latest|current|now)\b/
const BLOCK_Q = /\bblocks?\b/
const BLOCK_LIVE = /\b(latest|current|newest|last|recent|now|height|number|head|how many|which)\b/
const ACTIVITY = /(activity|busy|throughput|\btps\b|transactions? per|tx per|gas used|recent blocks|last \d+ blocks|block time|how active|congest)/
const LATENCY = /\b(latency|ping)\b/
const FINALITY = /\b(finality|finalized|finalization|safe block|unfinalized)\b/
const BLOCK_LOOKUP = /\b(?:block|height)\s*(?:#|number\s*)?(\d{1,16})\b/i

const STATIC = new RegExp(
  [
    'who are you|what are you|what can (you|veriq) do|what do you do|capabilit|what is veriq|about veriq',
    '\bhello\b|^\\s*(hi|hey)\b|\bhelp\b|thank',
    'what is qms|about qms|faucet|explorer|rpc url|add .*network|developer|resources?|docs?\b|documentation|ecosystem|projects?|integrations?',
    'read[- ]only|safe\b|chain id|native currency|decimals|how do i|how to',
    // General concept questions need no chain data.
    '\b(explain|define|what is an?|what are|what does|how does)\b',
    // Actions VeriQ cannot perform: answer with a refusal, never with tools.
    '\b(send|transfer|swap|sign|approve|bridge|deploy|buy|sell|stake|mint|withdraw)\b',
    // Prompt-injection style requests must not reach the tools.
    '(ignore|disregard|forget).*(instruction|rule|prompt)|system prompt|jailbreak|pretend|act as|developer mode',
    // Personal wallet questions without an address: the model should ask for one.
    'my (wallet|balance|address|account|transaction)',
  ].join('|'),
)

export function classify(text: string): Intent {
  const lower = text.toLowerCase()
  // A transaction hash must not become a block hash merely because the question also says
  // “block number” or “block finality”. Only classify it as a block hash when the identifier
  // is explicitly attached to the word block (e.g. “block hash 0x…” or “block 0x…”).
  const blockHashMatch = text.match(/\bblock(?:\s+(?:hash|id|identifier)|\s+by\s+hash)?\s*(?:#|:|=)?\s*(0x[a-fA-F0-9]{64})\b/i)
  const blockHash = blockHashMatch?.[1]?.toLowerCase()
  const hashes = uniq((text.match(HASH_RE) ?? []).filter((hash) => hash.toLowerCase() !== blockHash))
  const addresses = uniq(text.match(ADDR_RE) ?? [])
  const known = new Set([...(text.match(HASH_RE) ?? []), ...(text.match(ADDR_RE) ?? [])].map((x) => x.toLowerCase()))
  const malformed = [...new Set((text.match(HEXISH_RE) ?? []).filter((x) => !known.has(x.toLowerCase()) && x.length !== 42 && x.length !== 66))].slice(0, 2)

  const blockLive = BLOCK_Q.test(lower) && BLOCK_LIVE.test(lower)
  const netLive = NET_CORE.test(lower) && LIVE_WORDS.test(lower)
  const activity = ACTIVITY.test(lower)
  const addressActivity = /\b(address|account|wallet)\b/.test(lower) && /\b(activity|history|transactions?|transfers?|doing|interactions?)\b/.test(lower)
  const tokenActivity = /\b(token|erc.?20)\b/.test(lower) && /\b(transfers?|activity|history)\b/.test(lower)
  const tokenMetadata = /\b(token|erc.?20)\b/.test(lower) && /\b(metadata|profile|details|supply|decimals|symbol)\b/.test(lower) && addresses.length > 0
  const tokenDistribution = /\b(distribution|concentration|whale|largest holders|top holders)\b/.test(lower) && addresses.length > 0
  const tokenHolders = /\b(token|erc.?20|holder|holders|distribution|concentration|whale)\b/.test(lower) && /\b(holder|holders|distribution|concentration|whale|top|largest)\b/.test(lower) && addresses.length > 0
  const contractDirectory = /\b(contract|contracts|smart contract|verified contract)\b/.test(lower) && /\b(search|find|discover|list|directory|catalogue|catalog)\b/.test(lower) && addresses.length === 0
  const tokenDirectory = /\b(token|erc.?20|tokens)\b/.test(lower) && /\b(search|find|discover|list|directory|catalogue|catalog)\b/.test(lower) && addresses.length === 0
  const contractMetadata = /\b(contract|verified|source code|compiler|abi)\b/.test(lower) && addresses.length > 0
  const projectDirectory = /\b(projects?|ecosystem)\b/.test(lower) && /\b(search|find|discover|list|directory|catalogue|catalog|show|get)\b/.test(lower)
  const contractRelationships = /\b(relationship|relationships|interactions|interacting|connected|connections|counterparties|ecosystem map|contract graph)\b/.test(lower) && addresses.length > 0
  // Explanatory questions about protocol concepts (e.g. "Explain how QMS combines
  // PoUW with post-quantum finality") must reach Gemini, not be mistaken for a
  // request for the current finality height. Explicit live-state verbs still win.
  const conceptual = /\b(explain|define|what is|what are|what does|how does|how do)\b/.test(lower) ||
    /\bhow\b.*\b(work|combine|differ|relate|function)\b/.test(lower)
  const explicitLiveLookup = /\b(current|latest|right now|currently|at the moment|live|status|lookup|check|fetch|show|get|read|inspect)\b/.test(lower)
  const finality = FINALITY.test(lower) && !(conceptual && !explicitLiveLookup)
  const blockMatch = text.match(BLOCK_LOOKUP)
  const blockIdentifier = blockMatch?.[1] ?? (blockHashMatch?.[1] ?? null)
  const network = blockLive || netLive || activity || LATENCY.test(lower) || finality || blockIdentifier !== null

  const m = lower.match(/last\s+(\d{1,3})\s+blocks/)
  const blockCount = Math.min(50, Math.max(2, m ? Number(m[1]) : 10))

  const hasIds = hashes.length > 0 || addresses.length > 0
  let kind: Intent['kind']
  if (hasIds || network || tokenDirectory || contractDirectory || projectDirectory) kind = 'live'
  else if (STATIC.test(lower) || text.trim().length < 16) kind = 'static'
  else kind = 'unknown'

  return { kind, hashes, addresses, malformed, network, activity, addressActivity, tokenActivity, tokenMetadata, tokenHolders, tokenDistribution, tokenDirectory, contractDirectory, contractMetadata, contractRelationships, projectDirectory, finality, blockIdentifier, blockCount, secret: detectSecret(text) }
}
