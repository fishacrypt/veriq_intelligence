import { geminiConfigured } from './chat'
import { handle } from './app'
import { log } from './metrics'
import { ALLOWED, PROD } from './protect'

/** Standalone local/long-running server. PORT or VERIQ_API_PORT override the 3001 default. (Vercel uses api/*.ts instead.) */
function resolvePort(): number {
  for (const raw of [process.env.PORT, process.env.VERIQ_API_PORT]) {
    const n = Number(raw)
    if (raw && Number.isInteger(n) && n >= 1 && n <= 65535) return n
  }
  return 3001
}
const PORT = resolvePort()
// All interfaces by default. Override with VERIQ_API_HOST (for example 127.0.0.1 or ::).
const HOST = process.env.VERIQ_API_HOST || '0.0.0.0'

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  idleTimeout: 120, // seconds; streaming answers can be slow
  maxRequestBodySize: 64 * 1024, // hard transport-level cap; the chat route enforces a tighter 32 KB itself
  fetch: (req, srv) => handle(req, { ip: srv.requestIP(req)?.address }),
})

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    server.stop()
    process.exit(0)
  })
}

console.log(`VeriQ API listening on ${HOST}:${PORT} (${PROD ? 'production' : 'development'}, Gemini ${geminiConfigured() ? 'configured' : 'not configured'})`)
if (PROD && ALLOWED.length === 0) {
  console.warn('ALLOWED_ORIGINS is empty: only same-origin browser requests are accepted. Set it to your frontend origin(s).')
}
if (PROD && process.env.VERIQ_TRUST_PROXY !== 'true') {
  console.warn('VERIQ_TRUST_PROXY is not "true": behind a reverse proxy (e.g. Railway) all clients share one rate-limit bucket.')
}
log('startup', { port: PORT, prod: PROD, gemini: geminiConfigured(), allowedOrigins: ALLOWED.length })
