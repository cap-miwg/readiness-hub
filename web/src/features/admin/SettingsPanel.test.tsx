import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { expectNoA11yViolations } from '../../test/axe'
import SettingsPanel from './SettingsPanel'

it('names the editable lists and connects validation feedback to its input', async () => {
  server.use(http.get('/api/admin/settings', () => HttpResponse.json({
    excludedUnits: ['999'], memberTypes: ['SENIOR', 'CADET'],
  })))
  const { user, container } = renderWithProviders(<SettingsPanel />)
  const excluded = await screen.findByRole('textbox', { name: 'Excluded units' })
  expect(screen.getByRole('textbox', { name: 'Included member types' })).toBeInTheDocument()
  await expectNoA11yViolations(container)
  await user.type(excluded, 'too-long{Enter}')
  expect(excluded).toHaveAttribute('aria-invalid', 'true')
  expect(excluded).toHaveAccessibleDescription(/Unit must be 1-6 letters or digits/)
  expect(screen.getByRole('alert')).toHaveTextContent('Unit must be 1-6 letters or digits')
  await user.clear(excluded)
  await user.type(excluded, '998{Enter}')
  expect(excluded).not.toHaveAttribute('aria-invalid')
  await user.click(screen.getByRole('button', { name: 'Remove 998' }))
  expect(screen.queryByRole('button', { name: 'Remove 998' })).not.toBeInTheDocument()
})
