import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'

/** An ingest or recompute publishes a revision only after its data commits. */
export function useDatasetSync(revision: string | null | undefined) {
  const client = useQueryClient()
  const previous = useRef<string>()
  useEffect(() => {
    if (!revision) return
    const changed = previous.current !== undefined && previous.current !== revision
    previous.current = revision
    if (changed) {
      // Active views refetch; inactive member/scope caches are stale on next use.
      // Keep meta out to avoid triggering another poll from its own response.
      void client.invalidateQueries({ predicate: query => query.queryKey[0] !== 'meta' })
    }
  }, [client, revision])
}
