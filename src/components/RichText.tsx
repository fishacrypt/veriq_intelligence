import { Fragment, type ReactNode } from 'react'

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)<]+)/g

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((chunk, i) => {
    if (chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4) return <strong key={i} className="font-semibold text-white">{chunk.slice(2, -2)}</strong>
    if (chunk.startsWith('`') && chunk.endsWith('`') && chunk.length > 2) return <code key={i} className="break-all rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[12.5px] text-mint">{chunk.slice(1, -1)}</code>
    if (/^https?:\/\//.test(chunk)) {
      const clean = chunk.replace(/[.,;:]+$/, '')
      return (
        <Fragment key={i}>
          <a href={clean} target="_blank" rel="noopener noreferrer" className="break-all text-mint underline decoration-mint/30 underline-offset-2 hover:decoration-mint">{clean}</a>
          {chunk.slice(clean.length)}
        </Fragment>
      )
    }
    return <Fragment key={i}>{chunk}</Fragment>
  })
}

/** Small, safe markdown subset: paragraphs, bullets, bold, inline code, links. No HTML is ever injected. */
export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/)
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-neutral-200">
      {blocks.map((b, i) => {
        const lines = b.split('\n')
        if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-mint/60">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ''))}</li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i} className="whitespace-pre-wrap text-pretty">
            {inline(b)}
          </p>
        )
      })}
    </div>
  )
}
