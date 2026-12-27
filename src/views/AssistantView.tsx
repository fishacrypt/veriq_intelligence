import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Loader2, Paperclip, FileText, X, Square, Trash2, TriangleAlert } from 'lucide-react'
import { useChat, type ChatMessage, type ChatAttachment } from '@/state/ChatContext'
import { useNetwork } from '@/state/NetworkContext'
import { RichText } from '@/components/RichText'
import { ToolCard } from '@/components/ToolCard'
import { LogoMark } from '@/components/Logo'
import { SUGGESTIONS } from '@/components/OverviewParts'

function Bubble({ m }: { m: ChatMessage }) {
  if (m.role === 'user') {
    return (
      <div className="flex justify-end animate-fadeUp">
        <div className="max-w-[85%] space-y-2 rounded-[22px] rounded-br-md bg-white/[0.1] px-4 py-3 text-[15px] text-white">
          {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
          {m.attachments?.map((file) => (
            <div key={`${file.name}-${file.size}`} className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs">
              {file.mediaType.startsWith('image/') ? <img src={`data:${file.mediaType};base64,${file.data}`} alt={file.name} className="h-12 w-12 rounded-lg object-cover" /> : <FileText size={18} />}
              <span className="max-w-[190px] truncate">{file.name}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="flex gap-3 animate-fadeUp">
      <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07]">
        <LogoMark size={18} />
      </span>
      <div className="min-w-0 flex-1">
        {m.parts.map((p, i) => (p.kind === 'tool' ? <ToolCard key={p.call.id} call={p.call} /> : <RichText key={i} text={p.text} />))}
        {m.pending && m.parts.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Loader2 size={14} className="animate-spin" /> Thinking…
          </p>
        )}
        {m.pending && m.parts.length > 0 && m.parts[m.parts.length - 1].kind === 'tool' && m.parts.every((p) => p.kind !== 'tool' || p.call.state !== 'running') && (
          <p className="flex items-center gap-2 text-sm text-mute">
            <Loader2 size={14} className="animate-spin" /> Writing answer…
          </p>
        )}
        {m.error && (
          <div className="mt-2 flex items-start gap-2.5 rounded-2xl bg-red-500/10 px-3.5 py-3 text-sm text-red-200 ring-1 ring-red-400/20" role="alert">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            <span>{m.error}</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function AssistantView() {
  const { messages, busy, send, stop, clear, mode } = useChat()
  const { apiStatus } = useNetwork()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<ChatAttachment[]>([])
  const [fileError, setFileError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (messages.length > 0) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const submit = () => {
    if ((!text.trim() && files.length === 0) || busy) return
    void send(text, files)
    setText('')
    setFiles([])
    setFileError('')
  }
  const direct = mode === 'direct' || (mode === null && apiStatus !== null && !apiStatus.geminiConfigured)
  const rpcMode = mode === 'rpc'
  const allowedTypes = ['image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain','text/markdown','text/csv','application/json']
  const addFiles = async (selected: FileList | null) => {
    if (!selected) return
    setFileError('')
    const next = [...files]
    for (const file of Array.from(selected)) {
      if (!allowedTypes.includes(file.type)) { setFileError(`${file.name}: unsupported file type.`); continue }
      if (file.size > 1024 * 1024) { setFileError(`${file.name}: maximum file size is 1 MB.`); continue }
      if (next.length >= 2) { setFileError('You can attach up to 2 files per message.'); break }
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
        reader.onerror = () => reject(new Error('Could not read selected file.'))
        reader.readAsDataURL(file)
      })
      next.push({ name: file.name, mediaType: file.type, size: file.size, data })
    }
    setFiles(next)
  }

  return (
    <div className="card flex h-[calc(100dvh-290px)] min-h-[440px] flex-col overflow-hidden md:h-[calc(100dvh-246px)] lg:h-[calc(100dvh-210px)] lg:min-h-[520px]">
      <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
        <div>
          <h2 className="font-display text-[22px] font-medium">VeriQ Assistant</h2>
          <p className="text-xs text-mute">Read-only. Live answers come from QMS Testnet RPC tools.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={direct ? 'chip bg-amber-400/15 text-amber-200' : 'chip-mint'}>{rpcMode ? 'Live RPC' : direct ? 'Direct mode' : (apiStatus?.model ?? 'Gemini')}</span>
          <button onClick={clear} disabled={busy || messages.length === 0} aria-label="Clear conversation" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-mute transition hover:text-white disabled:opacity-40">
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {direct && (
        <p className="border-b border-line bg-amber-400/[0.06] px-6 py-2 text-xs text-amber-200/90">
          Gemini is not configured on the server (GOOGLE_GENERATIVE_AI_API_KEY). VeriQ answers common questions directly from live RPC data.
        </p>
      )}

      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-8">
        {messages.length === 0 ? (
          <div className="m-auto flex max-w-md flex-col items-center py-2 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.07]">
              <LogoMark size={30} />
            </span>
            <h3 className="mt-4 font-display text-2xl font-medium">Intelligence you can verify.</h3>
            <p className="mt-2 text-sm text-mute">Ask about the QMS network, paste a public address, or a transaction hash.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => void send(s)} className="rounded-full bg-white/[0.07] px-3.5 py-2 text-xs text-neutral-300 transition hover:bg-white/[0.13] hover:text-white">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => <Bubble key={m.id} m={m} />)
        )}
        <div ref={endRef} />
      </div>

      <form
        className="m-4 flex flex-col gap-2 rounded-[22px] bg-white/[0.07] p-2 ring-1 ring-white/[0.06] focus-within:ring-mint/40"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input ref={fileRef} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,application/json" className="hidden" onChange={(e) => { void addFiles(e.target.files); e.currentTarget.value = '' }} />
        {files.length > 0 && <div className="flex flex-wrap gap-2 px-2 pt-1">{files.map((file) => <span key={`${file.name}-${file.size}`} className="flex items-center gap-2 rounded-lg bg-white/[0.08] px-2 py-1 text-xs text-neutral-200">{file.name}<button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((all) => all.filter((x) => x !== file))}><X size={13}/></button></span>)}</div>}
        {fileError && <p role="alert" className="px-2 text-xs text-red-300">{fileError}</p>}
        <div className="flex items-end gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy || files.length >= 2} aria-label="Attach images or files" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-white/[0.08] text-neutral-300 disabled:opacity-40"><Paperclip size={17}/></button>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder="Ask VeriQ…"
          aria-label="Message VeriQ"
          className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-3 text-[15px] text-white outline-none placeholder:text-mute"
        />
        {busy ? (
          <button type="button" onClick={stop} aria-label="Stop generating" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/10 text-white">
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button type="submit" disabled={!text.trim() && files.length === 0} aria-label="Send message" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-mint text-black transition disabled:opacity-40">
            <ArrowUp size={18} />
          </button>
        )}
        </div>
      </form>
    </div>
  )
}
