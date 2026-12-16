import { useMemo } from 'react'
import type { BlockSummary } from '@/lib/qms-types'

/**
 * Abstract rendering of the QMS network. The outer ring shows the most recent blocks:
 * node size follows each block's transaction count. Without data the nodes stay dim.
 */
export function NetworkVisual({ blocks, online }: { blocks: BlockSummary[]; online: boolean }) {
  const N = 14
  const nodes = useMemo(() => {
    const recent = blocks.slice(-N)
    const max = Math.max(1, ...recent.map((b) => b.txCount))
    return Array.from({ length: N }, (_, i) => {
      const b = recent[i - (N - recent.length)]
      const a = (i / N) * Math.PI * 2 - Math.PI / 2
      const ring = i % 2 === 0 ? 205 : 170
      return { x: 300 + Math.cos(a) * ring, y: 300 + Math.sin(a) * ring * 0.82, r: b ? 3 + (b.txCount / max) * 6 : 3, live: Boolean(b), n: b?.number }
    })
  }, [blocks])

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      <svg viewBox="0 0 600 600" className="h-full max-h-[620px] w-full max-w-[620px]">
        <defs>
          <radialGradient id="core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7ee8a8" stopOpacity="0.55" />
            <stop offset="45%" stopColor="#4ade80" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="floor" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7ee8a8" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <circle cx="300" cy="300" r="290" fill="url(#floor)" />
        <circle cx="300" cy="300" r="250" fill="url(#core)" />
        <g className="origin-center animate-orbit" style={{ transformOrigin: '300px 300px' }}>
          <ellipse cx="300" cy="300" rx="205" ry="168" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 7" />
          <ellipse cx="300" cy="300" rx="170" ry="139" fill="none" stroke="rgba(255,255,255,0.06)" />
        </g>
        <ellipse cx="300" cy="300" rx="110" ry="90" fill="none" stroke="rgba(126,232,168,0.18)" />
        {nodes.map((n, i) => (
          <line key={`l${i}`} x1="300" y1="300" x2={n.x} y2={n.y} stroke="url(#edge)" strokeWidth="0.8" opacity={n.live && online ? 0.9 : 0.25} />
        ))}
        {nodes.map((n, i) => (
          <line key={`c${i}`} x1={n.x} y1={n.y} x2={nodes[(i + 1) % N].x} y2={nodes[(i + 1) % N].y} stroke="rgba(255,255,255,0.07)" strokeWidth="0.8" />
        ))}
        {nodes.map((n, i) => (
          <g key={`n${i}`}>
            {n.live && online && i === N - 1 && <circle cx={n.x} cy={n.y} r={n.r} fill="#7ee8a8" className="animate-pulseRing" style={{ transformOrigin: `${n.x}px ${n.y}px` }} />}
            <circle cx={n.x} cy={n.y} r={n.r} fill={n.live && online ? '#7ee8a8' : '#55555a'} opacity={n.live && online ? 0.95 : 0.7} />
          </g>
        ))}
        <circle cx="300" cy="300" r="46" fill="#161617" stroke="rgba(126,232,168,0.5)" strokeWidth="1.2" />
        {online && <circle cx="300" cy="300" r="46" fill="none" stroke="#7ee8a8" className="animate-pulseRing" style={{ transformOrigin: '300px 300px' }} />}
        <g transform="translate(300 300) scale(0.85) translate(-23 -21)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4l16.5 33a4 4 0 0 0 7 0L43 4" stroke="#7ee8a8" strokeWidth="5" />
          <path d="M14 13l8 8 17-19" stroke="#f4f4f5" strokeWidth="5" opacity="0.9" />
        </g>
      </svg>
    </div>
  )
}
