import { expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import AuditTable from './AuditTable'

it('filters loaded actions and opens complete recorded details', async () => {
  server.use(http.get('/api/admin/audit', () => HttpResponse.json({ entries: [
    { id: 11, at: '2026-09-05T12:00:00Z', actorEmail: 'qa@example.org', action: 'settings.update', detail: { note: 'Complete synthetic detail for review' } },
    { id: 12, at: '2026-09-04T12:00:00Z', actorEmail: 'other@example.org', action: 'announcement.create', detail: {} },
  ] })))
  const { user } = renderWithProviders(<AuditTable />)
  await screen.findByText('2 of 2 loaded entries')
  await user.type(screen.getByRole('searchbox', { name: 'Find an action' }), 'settings')
  expect(screen.getByText('1 of 2 loaded entries')).toBeInTheDocument()
  await user.click(screen.getAllByText('settings.update')[0]!)
  const dialog = await screen.findByRole('dialog', { name: 'Audit entry' })
  expect(within(dialog).getByText('qa@example.org')).toBeInTheDocument()
  expect(within(dialog).getByText(/Complete synthetic detail for review/)).toBeInTheDocument()
  await user.keyboard('{Escape}')
  await user.clear(screen.getByRole('searchbox', { name: 'Find an action' }))
  await user.type(screen.getByRole('searchbox', { name: 'Find an action' }), 'no-match')
  await user.click(screen.getByRole('button', { name: 'Clear search' }))
  expect(screen.getByText('2 of 2 loaded entries')).toBeInTheDocument()
})
