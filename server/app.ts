import { ECOSYSTEM } from '../src/lib/qms-knowledge.js'
import { getEcosystemProjects } from '../src/lib/qms-projects.js'
import type { ApiStatus } from '../src/lib/qms-types.js'
import { GEMINI_MODEL, chatBodySchema, chatStream, geminiConfigured } from './chat.js'
import { log } from './metrics.js'
import { getAddressActivity, getAddressTokenTransfers, getContractMetadata, getTokenMetadata, getTokenHolders, searchTokenDirectory, searchVerifiedContracts, getContractRelationships, getTokenDistribution } from './explorer.js'
import { MAX_BLOCKS, MIN_BLOCKS, getBlockInfo, getFinalityStatus, getNetworkStatus, getRecentBlocks, getTransactionInfo, getWalletInfo } from './qms.js'
import { PROD, acquireChatSlot, checkRate, clientKey, originPolicy, readJsonBody, type Bucket } from './protect.js'

/**
 * Portable request handler built only on Web-standard Request/Response.
 * `server/index.ts` mounts it on Bun.serve. A serverless host can mount the same function
 * (see README "Deployment") without touching the logic here.
 */
export interface RequestContext {
  /**
   * Address of the caller. Provide it only when the value is trustworthy (a socket address, or a header that the
   * hosting platform itself overwrites). It is the rate-limit key unless VERIQ_TRUST_PROXY=true.
   */
  ip?: string
  /**
   * Path prefix to strip before routing. Vercel delivers `/api/network` to the function, while the local server
   * receives `/network` (the Vite dev proxy removes `/api`). Both reach the same routes.
   */
  basePath?: string
}

const MAX_CHAT_BODY_BYTES = 4 * 1024 * 1024
const MAX_PATH_LENGTH = 200
const MAX_PARAM_LENGTH = 100

const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
}

function respond(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...extra } })
}
const fail = (status: number, error: string, extra?: Record<string, string>) => respond({ error }, status, extra)

/** Decode one path segment safely. Returns null when it is malformed, nested or too long. */
function segment(raw: string): string | null {
  if (!raw || raw.length > MAX_PARAM_LENGTH || raw.includes('/')) return null
  try {
    return decodeURIComponent(raw)
  } catch {
    return null
  }
}

function applyCors(res: Response, corsOrigin: string | null): Response {
  if (corsOrigin) {
    res.headers.set('access-control-allow-origin', corsOrigin)
    res.headers.append('vary', 'Origin')
  }
  return res
}

type Route = { bucket: Bucket; methods: string[] }

function route(path: string): (Route & { name: string; param?: string }) | null {
  if (path === '/health') return { name: 'health', bucket: 'read', methods: ['GET'] }
  if (path === '/status') return { name: 'status', bucket: 'read', methods: ['GET'] }
  if (path === '/network') return { name: 'network', bucket: 'read', methods: ['GET'] }
  if (path === '/blocks') return { name: 'blocks', bucket: 'read', methods: ['GET'] }
  if (path === '/finality') return { name: 'finality', bucket: 'read', methods: ['GET'] }
  if (path.startsWith('/block/')) return { name: 'block', bucket: 'lookup', methods: ['GET'], param: path.slice(7) }
  if (path === '/tokens') return { name: 'tokens', bucket: 'lookup', methods: ['GET'] }
  if (path === '/contracts') return { name: 'contracts', bucket: 'lookup', methods: ['GET'] }
  if (path === '/ecosystem') return { name: 'ecosystem', bucket: 'read', methods: ['GET'] }
  if (path === '/chat') return { name: 'chat', bucket: 'chat', methods: ['POST'] }
  if (path.startsWith('/wallet/')) return { name: 'wallet', bucket: 'lookup', methods: ['GET'], param: path.slice(8) }
  if (path.startsWith('/relationships/')) return { name: 'relationships', bucket: 'lookup', methods: ['GET'], param: path.slice(14) }
  if (path.startsWith('/address/')) return { name: 'address', bucket: 'lookup', methods: ['GET'], param: path.slice(9) }
  if (path.startsWith('/tx/')) return { name: 'tx', bucket: 'lookup', methods: ['GET'], param: path.slice(4) }
  return null
}

export async function handle(req: Request, ctx: RequestContext = {}): Promise<Response> {
  const t0 = performance.now()
  let routeName = 'unmatched'
  let status = 500
  let cors: string | null = null
  const done = (s: number, res: Response) => {
    status = s
    return res
  }
  try {
    if (req.url.length > 2048) return done(414, fail(414, 'URL too long.'))
    const url = new URL(req.url)
    let path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname
    const base = ctx.basePath
    if (base && path.startsWith(`${base}/`)) path = path.slice(base.length)
    if (path.length > MAX_PATH_LENGTH) return done(414, fail(414, 'URL too long.'))

    const policy = originPolicy(req)
    cors = policy.corsOrigin
    if (!policy.allowed) return done(403, fail(403, 'Origin not allowed.'))

    if (req.method === 'OPTIONS') {
      status = 204
      const h: Record<string, string> = { ...SECURITY_HEADERS }
      if (policy.corsOrigin) {
        h['access-control-allow-origin'] = policy.corsOrigin
        h['access-control-allow-methods'] = 'GET, POST, OPTIONS'
        h['access-control-allow-headers'] = 'content-type'
        h['access-control-max-age'] = '600'
        h.vary = 'Origin'
      }
      return new Response(null, { status: 204, headers: h })
    }

    const r = route(path)
    if (!r) return done(404, applyCors(fail(404, 'Not found.'), cors))
    routeName = r.name
    if (!r.methods.includes(req.method)) return done(405, applyCors(fail(405, 'Method not allowed.', { allow: r.methods.join(', ') }), cors))

    const key = clientKey(req, ctx.ip)
    const rate = checkRate(r.bucket, key)
    if (!rate.ok) {
      status = 429
      return applyCors(fail(429, 'Too many requests. Please slow down and try again shortly.', { 'retry-after': String(rate.retryAfterSec) }), cors)
    }

    let res: Response
    switch (r.name) {
      case 'health':
        res = respond({ ok: true }, 200)
        break
      case 'status': {
        const s: ApiStatus = { geminiConfigured: geminiConfigured(), model: GEMINI_MODEL }
        res = respond(s, 200)
        break
      }
      case 'network':
        res = respond(await getNetworkStatus(), 200)
        break
      case 'ecosystem':
        res = url.searchParams.get('kind') === 'projects'
          ? respond(getEcosystemProjects(url.searchParams.get('q') ?? ''), 200)
          : respond(ECOSYSTEM, 200)
        break
      case 'contracts': {
        const query = url.searchParams.get('q') ?? ''
        const cursor = url.searchParams.get('cursor') ?? undefined
        res = respond(await searchVerifiedContracts(query, cursor), 200)
        break
      }
      case 'tokens': {
        const query = url.searchParams.get('q') ?? ''
        res = respond(await searchTokenDirectory(query), 200)
        break
      }
      case 'finality':
        res = respond(await getFinalityStatus(), 200)
        break
      case 'block': {
        const value = segment(r.param ?? '')
        if (value === null) { res = fail(400, 'Malformed block identifier.'); break }
        res = respond(await getBlockInfo(value), 200)
        break
      }
      case 'blocks': {
        const raw = url.searchParams.get('count')
        let count = 20
        if (raw !== null) {
          if (!/^\d{1,3}$/.test(raw)) {
            res = fail(400, `count must be an integer between ${MIN_BLOCKS} and ${MAX_BLOCKS}.`)
            break
          }
          count = Number(raw)
          if (count < MIN_BLOCKS || count > MAX_BLOCKS) {
            res = fail(400, `count must be an integer between ${MIN_BLOCKS} and ${MAX_BLOCKS}.`)
            break
          }
        }
        res = respond(await getRecentBlocks(count), 200)
        break
      }
      case 'relationships': {
        const value = segment(r.param ?? '')
        if (value === null) { res = fail(400, 'Malformed address.'); break }
        res = respond(await getContractRelationships(value), 200)
        break
      }
      case 'address': {
        const value = segment(r.param ?? '')
        if (value === null) { res = fail(400, 'Malformed address.'); break }
        const kind = url.searchParams.get('kind') ?? 'activity'
        const cursor = url.searchParams.get('cursor') ?? undefined
        if (kind === 'relationships') res = respond(await getContractRelationships(value), 200)
        else if (kind === 'activity') res = respond(await getAddressActivity(value, cursor), 200)
        else if (kind === 'tokens') res = respond(await getAddressTokenTransfers(value, cursor), 200)
        else if (kind === 'contract') res = respond(await getContractMetadata(value), 200)
        else if (kind === 'token') res = respond(await getTokenMetadata(value), 200)
        else if (kind === 'holders') res = respond(await getTokenHolders(value, cursor), 200)
        else if (kind === 'distribution') res = respond(await getTokenDistribution(value), 200)
        else res = fail(400, 'kind must be activity, tokens, contract, token, holders, or distribution.')
        break
      }
      case 'wallet':
      case 'tx': {
        const value = segment(r.param ?? '')
        if (value === null) {
          res = fail(400, 'Malformed path parameter.')
          break
        }
        // Domain-level problems (bad checksum, unknown tx, RPC failure) are returned as { ok:false, errorKind } with
        // HTTP 200 so the existing UI can show the message. Structural problems above are real HTTP errors.
        res = respond(r.name === 'wallet' ? await getWalletInfo(value) : await getTransactionInfo(value), 200)
        break
      }
      case 'chat': {
        const body = await readJsonBody(req, MAX_CHAT_BODY_BYTES)
        if (!body.ok) {
          log('chat-request-rejected', { reason: body.status === 413 ? 'body-too-large' : body.status === 415 ? 'unsupported-content-type' : 'invalid-json', status: body.status })
          res = fail(body.status, body.error)
          break
        }
        const parsed = chatBodySchema.safeParse(body.value)
        if (!parsed.success) {
          const issues = parsed.error.issues.slice(0, 8).map((issue) => ({
            path: issue.path.join('.').slice(0, 120),
            code: issue.code,
            message: issue.message.slice(0, 160),
          }))
          log('chat-request-rejected', { reason: 'schema-validation', issues })
          res = fail(400, `Invalid chat request: ${issues.map((issue) => `${issue.path || 'request'} — ${issue.message}`).join('; ')}`)
          break
        }
        const release = acquireChatSlot(key)
        if (!release) {
          res = fail(429, 'Too many chats in progress. Wait for the current answer to finish.', { 'retry-after': '5' })
          break
        }
        res = new Response(chatStream(parsed.data.messages, req.signal, release), {
          headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'x-accel-buffering': 'no', ...SECURITY_HEADERS },
        })
        break
      }
      default:
        res = fail(404, 'Not found.')
    }
    status = res.status
    if (r.name !== 'chat') res.headers.set('server-timing', `total;dur=${Math.round(performance.now() - t0)}`)
    return applyCors(res, cors)
  } catch (e) {
    // Never leak internals. Log the error class only.
    log('error', { route: routeName, err: e instanceof Error ? e.name : 'unknown' })
    status = 500
    return applyCors(fail(500, 'Internal error.'), cors)
  } finally {
    log('req', { route: routeName, status, ms: Math.round(performance.now() - t0), prod: PROD })
  }
}
