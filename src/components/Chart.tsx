import { useId } from 'react'

const W = 400

/** Catmull-Rom to cubic bezier smoothing. */
function smooth(points: [number, number][]): string {
  if (points.length < 2) return ''
  let d = `M${points[0][0]},${points[0][1]}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`
  }
  return d
}

function project(values: number[], h: number, pad: number, min?: number, max?: number): [number, number][] {
  const lo = min ?? Math.min(...values)
  const hi = max ?? Math.max(...values)
  const span = hi - lo || 1
  return values.map((v, i) => [(i / Math.max(values.length - 1, 1)) * W, pad + (1 - (v - lo) / span) * (h - pad * 2)])
}

export function AreaChart({ values, height = 120, className }: { values: number[]; height?: number; className?: string }) {
  const id = useId()
  if (values.length < 2) return null
  const pts = project(values, height, 10)
  const line = smooth(pts)
  const area = `${line} L${W},${height} L0,${height} Z`
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4ade80" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="#7ee8a8" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  )
}

export interface Series {
  name: string
  color: string
  values: number[]
}

export function MultiLineChart({ series, height = 180 }: { series: Series[]; height?: number }) {
  const len = Math.max(0, ...series.map((s) => s.values.length))
  if (len < 2) return null
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label="Network activity chart">
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={W} y1={height * f} y2={height * f} stroke="rgba(255,255,255,0.05)" vectorEffect="non-scaling-stroke" />
      ))}
      {series.map((s) => {
        if (s.values.length < 2) return null
        const pts = project(s.values, height, 12)
        return <path key={s.name} d={smooth(pts)} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      })}
    </svg>
  )
}
