import { act, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useQuery } from '@tanstack/react-query'
import { useDatasetSync } from './useDatasetSync'
import { makeQueryClient, renderWithProviders } from '../test/render'

it('refreshes active data and marks inactive scopes stale once per new revision', async () => {
  const fetchData = vi.fn(async () => ({ count: 1 }))
  function View({ revision }: { revision?: string }) {
    useDatasetSync(revision)
    useQuery({ queryKey: ['overview', 490], queryFn: fetchData, staleTime: Infinity })
    return null
  }
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, gcTime: Infinity } })
  const { rerender } = renderWithProviders(<View revision="one" />, { queryClient })
  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(1))
  act(() => {
    queryClient.setQueryData(['member', 42], { synthetic: true })
    queryClient.setQueryData(['meta'], { dataRevision: 'two' })
  })
  rerender(<View revision="two" />)
  await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2))
  expect(queryClient.getQueryState(['member', 42])?.isInvalidated).toBe(true)
  expect(queryClient.getQueryState(['meta'])?.isInvalidated).toBe(false)
  rerender(<View revision={undefined} />)
  rerender(<View revision="two" />)
  expect(fetchData).toHaveBeenCalledTimes(2)
})
