import { expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../test/render'
import { expectNoA11yViolations } from '../test/axe'
import Settings from './Settings'

it('applies spacing and reduced motion immediately, persisting both preferences', async () => {
  const { user, container } = renderWithProviders(<Settings />)
  await user.click(screen.getByRole('radio', { name: /Compact/ }))
  await user.click(screen.getByRole('checkbox', { name: 'Reduce motion' }))
  expect(screen.getByRole('radio', { name: /Compact/ })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Reduce motion' })).toBeChecked()
  expect(JSON.parse(localStorage.getItem('rh.appearance')!)).toEqual({ density: 'compact', motion: 'reduce' })
  expect(screen.getByRole('status')).toHaveTextContent('Saved in this browser.')
  await expectNoA11yViolations(container)
})

it('resets only Hub section keys, preserving appearance, scope, and unrelated app storage', async () => {
  const retained = {
    'rh.appearance': JSON.stringify({ density: 'compact', motion: 'reduce' }),
    'rh.orgid': '490',
    'another-app': 'keep',
    'rh.sectionish': 'keep this too',
  }
  Object.entries(retained).forEach(([key, value]) => localStorage.setItem(key, value))
  localStorage.setItem('rh.section.unit-es', 'false')
  localStorage.setItem('rh.section.unit-cadets', 'true')
  const { user } = renderWithProviders(<Settings />)
  await user.click(screen.getByRole('button', { name: 'Reset section layout' }))
  expect(localStorage.getItem('rh.section.unit-es')).toBeNull()
  expect(localStorage.getItem('rh.section.unit-cadets')).toBeNull()
  Object.entries(retained).forEach(([key, value]) => expect(localStorage.getItem(key)).toBe(value))
  expect(localStorage.length).toBe(Object.keys(retained).length)
  expect(screen.getByRole('status')).toHaveTextContent('Section layout reset.')
})

it('reports a failed save without pretending the selected preference applied', async () => {
  const { user } = renderWithProviders(<Settings />)
  const set = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
  try {
    await user.click(screen.getByRole('radio', { name: /Compact/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('could not save this preference')
    expect(screen.getByRole('radio', { name: /Comfortable/ })).toBeChecked()
  } finally { set.mockRestore() }
})

it('reports a blocked layout reset', async () => {
  localStorage.setItem('rh.section.unit-es', 'false')
  const { user } = renderWithProviders(<Settings />)
  const remove = vi.spyOn(localStorage, 'removeItem').mockImplementation(() => { throw new Error('blocked') })
  try {
    await user.click(screen.getByRole('button', { name: 'Reset section layout' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reset the layout')
    expect(localStorage.getItem('rh.section.unit-es')).toBe('false')
  } finally { remove.mockRestore() }
})
