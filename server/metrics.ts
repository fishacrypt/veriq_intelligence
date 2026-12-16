/**
 * Minimal structured timing logs (one JSON object per line on stdout).
 * Never logs prompts, addresses, hashes, headers or secrets: only operation names, durations and outcomes.
 * Set VERIQ_LOG=off to silence.
 */
const ENABLED = process.env.VERIQ_LOG !== 'off'

export function log(event: string, fields: Record<string, string | number | boolean | undefined> = {}): void {
  if (!ENABLED) return
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...fields }))
}

export async function timed<T>(op: string, fn: () => Promise<T>, extra?: (r: T) => Record<string, string | number | boolean | undefined>): Promise<T> {
  const t0 = performance.now()
  try {
    const r = await fn()
    log('rpc', { op, ms: Math.round(performance.now() - t0), ok: true, ...(extra ? extra(r) : {}) })
    return r
  } catch (e) {
    log('rpc', { op, ms: Math.round(performance.now() - t0), ok: false, err: e instanceof Error ? e.name : 'unknown' })
    throw e
  }
}
