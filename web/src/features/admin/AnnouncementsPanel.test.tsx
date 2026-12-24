import { expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import AnnouncementsPanel from './AnnouncementsPanel'

it('clears a published draft so the next click cannot publish a duplicate', async () => {
  const published: unknown[] = []
  server.use(
    http.get('/api/admin/announcements', () => HttpResponse.json({ announcements: [] })),
    http.post('/api/admin/announcements', async ({ request }) => {
      published.push(await request.json())
      return HttpResponse.json({ ok: true, id: 42 })
    }),
  )
  const { user } = renderWithProviders(<AnnouncementsPanel />)
  await user.type(screen.getByTestId('announcement-title-input'), 'Synthetic notice')
  await user.type(screen.getByTestId('announcement-body-input'), 'Synthetic body')
  await user.click(screen.getByRole('button', { name: 'Publish announcement' }))
  await waitFor(() => expect(screen.getByTestId('announcement-title-input')).toHaveValue(''))
  expect(screen.getByTestId('announcement-body-input')).toHaveValue('')
  await user.click(screen.getByRole('button', { name: 'Publish announcement' }))
  expect(screen.getByText('Title is required.')).toBeInTheDocument()
  expect(published).toHaveLength(1)
})

it('retains a failed draft and allows it to be retried', async () => {
  let attempts = 0
  server.use(
    http.get('/api/admin/announcements', () => HttpResponse.json({ announcements: [] })),
    http.post('/api/admin/announcements', () => {
      attempts++
      return attempts === 1
        ? HttpResponse.json({ error: 'Synthetic temporary failure' }, { status: 503 })
        : HttpResponse.json({ ok: true, id: 42 })
    }),
  )
  const { user } = renderWithProviders(<AnnouncementsPanel />)
  await user.type(screen.getByTestId('announcement-title-input'), 'Keep this draft')
  await user.type(screen.getByTestId('announcement-body-input'), 'Do not lose this text.')
  await user.click(screen.getByRole('button', { name: 'Publish announcement' }))
  await screen.findByText(/Synthetic temporary failure/)
  expect(screen.getByTestId('announcement-title-input')).toHaveValue('Keep this draft')
  expect(screen.getByTestId('announcement-body-input')).toHaveValue('Do not lose this text.')
  await user.click(screen.getByRole('button', { name: 'Publish announcement' }))
  await waitFor(() => expect(screen.getByTestId('announcement-title-input')).toHaveValue(''))
  expect(attempts).toBe(2)
})
