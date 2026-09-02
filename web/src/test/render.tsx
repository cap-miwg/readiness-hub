/*
 * renderWithProviders: the app shell's providers, sized for one test.
 *
 * The real App wraps everything in QueryClientProvider + BrowserRouter and
 * nothing else (there is no auth/session/scope context: Layout takes `me` as a
 * prop, and pages read scope from the URL via lib/urlState's useSearchParams
 * hooks). So the doubles are: a FRESH QueryClient per test with retries off
 * (a 500 from MSW fails fast instead of retrying twice), and a MemoryRouter
 * seeded with the route under test, including any ?orgid=&descendants= scope.
 *
 * Usage:
 *   const { user } = renderWithProviders(<Home />, { route: '/?orgid=490' })
 *   await screen.findByTestId('home-greeting')
 *
 * `user` is a ready userEvent instance; prefer it over fireEvent so focus,
 * keyboard and pointer sequences behave like a real browser.
 */
import type { ReactElement, ReactNode } from 'react'
import { render, type RenderOptions, type RenderResult } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  })
}

export interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  /** Initial location, e.g. '/unit?orgid=490&descendants=1'. Default '/'. */
  route?: string
  /**
   * Mount the element under a <Route path=...> instead of bare, for components
   * that read useParams. Pages in this app use search params, so omit it.
   */
  path?: string
  queryClient?: QueryClient
}

export type RenderWithProvidersResult = RenderResult & {
  user: ReturnType<typeof userEvent.setup>
  queryClient: QueryClient
}

export function renderWithProviders(
  ui: ReactElement,
  { route = '/', path, queryClient = makeQueryClient(), ...rest }: RenderWithProvidersOptions = {},
): RenderWithProvidersResult {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>
          {path !== undefined ? (
            <Routes>
              <Route path={path} element={children} />
            </Routes>
          ) : (
            children
          )}
        </MemoryRouter>
      </QueryClientProvider>
    )
  }
  const user = userEvent.setup()
  return { user, queryClient, ...render(ui, { wrapper: Wrapper, ...rest }) }
}
