import { lazy, useState, type ComponentType } from 'react'
import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Link, Outlet, Route, Routes } from 'react-router-dom'
import { renderWithProviders } from '../test/render'
import RouteBoundary from './RouteBoundary'

afterEach(() => vi.restoreAllMocks())

function Shell() {
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <nav aria-label="Test navigation">
        <button onClick={() => setExpanded(!expanded)}>{expanded ? 'Menu open' : 'Menu closed'}</button>
        <Link to="/working">Working page</Link>
      </nav>
      <main><RouteBoundary><Outlet /></RouteBoundary></main>
    </>
  )
}

describe('route loading and recovery', () => {
  it('keeps navigation and shell state available while a page downloads', async () => {
    let finish!: (module: { default: ComponentType }) => void
    const Page = lazy(() => new Promise<{ default: ComponentType }>((resolve) => { finish = resolve }))
    const { user } = renderWithProviders(
      <Routes><Route element={<Shell />}><Route path="/" element={<Page />} /></Route></Routes>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Opening page...')
    await user.click(screen.getByRole('button', { name: 'Menu closed' }))
    await act(async () => { finish({ default: () => <h1>Loaded page</h1> }) })
    expect(await screen.findByRole('heading', { name: 'Loaded page' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Menu open' })).toBeVisible()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('recovers a failed import through full reload with scope intact or another route', async () => {
    // React logs caught render errors to console as well as the boundary.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module')))
    const { user } = renderWithProviders(
      <Routes>
        <Route element={<Shell />}>
          <Route path="/broken" element={<Broken />} />
          <Route path="/working" element={<h1>Working page</h1>} />
        </Route>
      </Routes>,
      { route: '/broken?orgid=490&descendants=1#es' },
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('This page could not open')
    expect(screen.getByRole('link', { name: 'Reload page' })).toHaveAttribute('href', '/broken?orgid=490&descendants=1#es')
    await user.click(screen.getByRole('button', { name: 'Menu closed' }))
    await user.click(screen.getByRole('link', { name: 'Working page' }))
    expect(screen.getByRole('heading', { name: 'Working page' })).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu open' })).toBeVisible()
  })
})
