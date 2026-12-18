import { handle } from './app.js'

/**
 * Entry used by the Vercel Functions in /api. It reuses the same request handler as the local server (server/app.ts):
 * there is no second implementation and no Bun.serve() here. Each function file just calls this.
 *
 * Client address: on Vercel the platform overwrites x-forwarded-for / x-vercel-forwarded-for with the real client IP
 * (client-supplied copies are discarded), so they are trusted here and ONLY when running on Vercel (VERCEL is set by
 * the platform). Anywhere else the address is left undefined rather than trusting a spoofable header.
 */
export function handleVercel(request: Request): Promise<Response> {
  const onVercel = Boolean(process.env.VERCEL)
  const ip = onVercel ? (request.headers.get('x-vercel-forwarded-for') ?? request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined : undefined
  return handle(request, { ip, basePath: '/api' })
}
