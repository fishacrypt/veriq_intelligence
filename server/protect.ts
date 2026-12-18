/**
 * Request protection primitives: body limits, CORS, client identification and rate limiting.
 *
 * RATE LIMITING SCOPE (read this before relying on it):
 * The limiter below keeps counters in this process's memory. It protects ONE running instance from a single
 * noisy client. It is NOT global protection:
 *   - with N instances (or serverless invocations that do not share memory) each has its own counters,
 *   - counters reset when the process restarts,
 *   - it cannot stop a distributed flood.
 * On Vercel Functions, instances are created and recycled by the platform, so each instance keeps its own counters.
 * For a hosted production deployment, enforce limits at the platform edge (Vercel Firewall rate limiting) or back
 * `RateLimiter` with a shared store. This in-memory limiter is a last-line safeguard that also keeps a single-process
 * deployment and local development honest.
 */

/** Fail closed: Vercel production and preview deployments are production even if NODE_ENV is not set. */
export const PROD = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview'

// ---------------------------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------------------------
export interface RateLimiter {
  hit(key: string): { ok: boolean; retryAfterSec: number }
}

/** Fixed-window counter, per process. Bounded memory. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>()
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000,
  ) {}

  hit(key: string) {
    const t = Date.now()
    let e = this.hits.get(key)
    if (!e || e.resetAt <= t) {
      if (this.hits.size >= this.maxKeys) this.evict(t)
      e = { count: 0, resetAt: t + this.windowMs }
      this.hits.set(key, e)
    }
    e.count++
    return { ok: e.count <= this.max, retryAfterSec: Math.max(1, Math.ceil((e.resetAt - t) / 1000)) }
  }

  private evict(t: number) {
    for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k)
    // Still full of live entries: drop the oldest insertions rather than refusing new clients.
    for (const k of this.hits.keys()) {
      if (this.hits.size < this.maxKeys * 0.9) break
      this.hits.delete(k)
    }
  }
}

const RATE_ON = process.env.VERIQ_RATE_LIMIT !== 'off'
const envInt = (name: string, d: number) => {
  const n = Number(process.env[name])
  return Number.isInteger(n) && n > 0 ? n : d
}

export type Bucket = 'chat' | 'lookup' | 'read'
const limiters: Record<Bucket, RateLimiter> = {
  // Chat triggers paid model calls, so it is the strictest.
  chat: new MemoryRateLimiter(envInt('VERIQ_RATE_CHAT_PER_MIN', 10), 60_000),
  lookup: new MemoryRateLimiter(envInt('VERIQ_RATE_LOOKUP_PER_MIN', 30), 60_000),
  read: new MemoryRateLimiter(envInt('VERIQ_RATE_READ_PER_MIN', 120), 60_000),
}

export function checkRate(bucket: Bucket, clientKey: string) {
  return RATE_ON ? limiters[bucket].hit(clientKey) : { ok: true, retryAfterSec: 0 }
}

/**
 * Identify the client. Forwarded headers are spoofable, so they are used ONLY when VERIQ_TRUST_PROXY=true,
 * i.e. when a trusted reverse proxy in front of the server overwrites them. Otherwise use the socket address.
 */
export function clientKey(req: Request, socketIp?: string): string {
  if (process.env.VERIQ_TRUST_PROXY === 'true') {
    // Railway documents X-Real-IP as the client address and overwrites any caller-supplied copy.
    const real = req.headers.get('x-real-ip')?.trim()
    const xff = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    const ip = real || xff
    if (ip && ip.length <= 64) return ip
  }
  return socketIp ?? 'unknown'
}

// ---------------------------------------------------------------------------------------------
// Concurrency caps for streaming chat (also per process)
// ---------------------------------------------------------------------------------------------
const MAX_CHAT_GLOBAL = envInt('VERIQ_MAX_CONCURRENT_CHATS', 16)
const MAX_CHAT_PER_CLIENT = 2
let chatsActive = 0
const chatsByClient = new Map<string, number>()

/** Returns a release function, or null when the caps are reached. */
export function acquireChatSlot(key: string): (() => void) | null {
  const mine = chatsByClient.get(key) ?? 0
  if (chatsActive >= MAX_CHAT_GLOBAL || mine >= MAX_CHAT_PER_CLIENT) return null
  chatsActive++
  chatsByClient.set(key, mine + 1)
  let released = false
  return () => {
    if (released) return
    released = true
    chatsActive--
    const n = (chatsByClient.get(key) ?? 1) - 1
    if (n <= 0) chatsByClient.delete(key)
    else chatsByClient.set(key, n)
  }
}

// ---------------------------------------------------------------------------------------------
// CORS / origin policy
// ---------------------------------------------------------------------------------------------
/**
 * Development: the Vite dev server proxies /api, so browsers talk same-origin and no CORS headers are needed.
 * Production: only origins listed in ALLOWED_ORIGINS (comma separated, exact match, no wildcards) may call the API
 * cross-origin. With no list, only same-origin browser requests are accepted.
 */
function parseOrigins(raw: string): string[] {
  const out: string[] = []
  for (const item of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    try {
      const u = new URL(item)
      if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !item.includes('*')) out.push(u.origin)
      else console.warn(`ALLOWED_ORIGINS: ignoring unsupported entry "${item}" (wildcards are not allowed)`)
    } catch {
      console.warn(`ALLOWED_ORIGINS: ignoring invalid entry "${item}" (expected e.g. https://app.example.com)`)
    }
  }
  return [...new Set(out)]
}

/** `ALLOWED_ORIGINS` is the documented variable; `VERIQ_ALLOWED_ORIGINS` is kept as a legacy alias. */
export const ALLOWED = parseOrigins(process.env.ALLOWED_ORIGINS ?? process.env.VERIQ_ALLOWED_ORIGINS ?? '')

const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/

export function originPolicy(req: Request): { allowed: boolean; origin: string | null; corsOrigin: string | null } {
  const origin = req.headers.get('origin')
  if (!origin) return { allowed: true, origin: null, corsOrigin: null } // non-browser clients and same-origin GETs
  // Development: nothing is blocked, and direct calls from a local web app (any localhost port) get CORS headers.
  if (!PROD) return { allowed: true, origin, corsOrigin: LOCALHOST_ORIGIN.test(origin) ? origin : null }
  if (ALLOWED.includes(origin)) return { allowed: true, origin, corsOrigin: origin }
  // Same-origin browser request (Origin host equals the Host the request was sent to).
  // Behind a proxy that rewrites Host, list the public origin in ALLOWED_ORIGINS instead.
  try {
    if (new URL(origin).host === req.headers.get('host')) return { allowed: true, origin, corsOrigin: null }
  } catch {
    /* malformed Origin falls through to rejection */
  }
  return { allowed: false, origin, corsOrigin: null }
}

// ---------------------------------------------------------------------------------------------
// Bounded body reading
// ---------------------------------------------------------------------------------------------
export type BodyResult = { ok: true; value: unknown } | { ok: false; status: number; error: string }

export async function readJsonBody(req: Request, maxBytes: number): Promise<BodyResult> {
  const type = req.headers.get('content-type') ?? ''
  if (!type.toLowerCase().startsWith('application/json')) return { ok: false, status: 415, error: 'Content-Type must be application/json.' }
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413, error: 'Request body too large.' }
  if (!req.body) return { ok: false, status: 400, error: 'Request body is required.' }
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined)
      return { ok: false, status: 413, error: 'Request body too large.' }
    }
    chunks.push(value)
  }
  const buf = new Uint8Array(size)
  let off = 0
  for (const c of chunks) {
    buf.set(c, off)
    off += c.byteLength
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf)) as unknown }
  } catch {
    return { ok: false, status: 400, error: 'Request body is not valid JSON.' }
  }
}
