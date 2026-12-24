import type { ApiError } from '../../api/client'
import { Banner, Button } from '../../components/ui'

type RecoverableQuery = {
  error: ApiError | null
  isFetching: boolean
  refetch: () => Promise<unknown>
}

export function QueryFailure({ query, label }: { query: RecoverableQuery; label: string }) {
  return (
    <Banner kind="warn" className="flex-wrap" action={
      <Button variant="secondary" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
        {query.isFetching ? 'Retrying…' : `Retry ${label.toLowerCase()}`}
      </Button>
    }>
      {label} could not be checked. {query.error?.message} Previously loaded figures may be out of date.
    </Banner>
  )
}

export function QueryStatus({ query }: { query: { isError: boolean } }) {
  return <span className="text-ink2">{query.isError ? 'Unavailable' : 'Checking…'}</span>
}
