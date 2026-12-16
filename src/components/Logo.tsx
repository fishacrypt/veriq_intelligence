export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M4 7l9.5 19a3 3 0 0 0 5.4 0L28 7" stroke="#7ee8a8" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 12.5l4.2 4.3L24 5.5" stroke="#f4f4f5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-[22px] font-medium tracking-tight">VeriQ</span>
    </div>
  )
}
