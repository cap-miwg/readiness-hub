import { expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../test/render'
import { server } from '../test/msw'
import { me } from '../test/fixtures'
import Login from './Login'

function Location() { return <output data-testid="location">{useLocation().pathname}</output> }

it('submits a development member preview with Enter and returns to Home after sign-in', async () => {
  let signedIn = false
  const submitted: unknown[] = []
  server.use(
    http.get('/api/me', () => signedIn ? HttpResponse.json(me) : HttpResponse.json({ error: 'unauthorized' }, { status: 401 })),
    http.get('/auth/dev/users', () => HttpResponse.json({ users: [{ email: 'admin@example.org', name: 'Test Admin' }] })),
    http.post('/auth/dev/login', async ({ request }) => {
      submitted.push(await request.json())
      signedIn = true
      return HttpResponse.json({ ok: true })
    }),
  )
  const { user } = renderWithProviders(<><Login /><Location /></>, { route: '/login' })
  await user.type(await screen.findByRole('textbox', { name: 'Preview as a member' }), '900101{Enter}')
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/))
  expect(submitted).toEqual([{ email: '900101@example.org' }])
})
