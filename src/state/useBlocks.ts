import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { BlockSummary } from '@/lib/qms-types'

/** Polls real recent blocks from the QMS RPC via the API. */
export function useBlocks(count: number, intervalMs = 15_000) {
  const [blocks, setBlocks] = useState<BlockSummary[]>([])
  const [loadedCount, setLoadedCount] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api.blocks(count)
      if (r.ok) {
        setBlocks(r.blocks)
        setUpdatedAt(r.checkedAt)
        setError(null)
      } else setError(r.error ?? 'Could not read blocks.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cannot reach the VeriQ API.')
    } finally {
      setLoadedCount(count)
    }
  }, [count])

  useEffect(() => {
    const first = setTimeout(() => void load(), 0)
    const id = setInterval(() => void load(), intervalMs)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [load, intervalMs])

  const loading = loadedCount !== count
  return { blocks, loading, error, updatedAt, reload: load }
}
