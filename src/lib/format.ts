export const shorten = (v: string, head = 6, tail = 4) => (v.length > head + tail + 2 ? `${v.slice(0, head)}…${v.slice(-tail)}` : v)

export const formatInt = (n: number) => new Intl.NumberFormat('en-US').format(n)

export function timeAgo(iso: string | number | undefined, nowMs = Date.now()): string {
  if (iso === undefined) return 'never'
  const t = typeof iso === 'number' ? iso : Date.parse(iso)
  const s = Math.max(0, Math.round((nowMs - t) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

export function formatQms(v: string | undefined, max = 6): string {
  if (v === undefined) return '-'
  const n = Number(v)
  if (n === 0) return '0'
  if (n < 1 / 10 ** max) return '<0.000001'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: max }).format(n)
}
