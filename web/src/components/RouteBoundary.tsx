import { Component, Suspense, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { LinkButton, Spinner } from './ui'

class PageErrorBoundary extends Component<
  { children: ReactNode; reloadHref: string },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <section role="alert" className="rounded-lg border border-hairline bg-paper p-6">
          <h1 className="font-display text-2xl font-bold text-ink">This page could not open</h1>
          <p className="mt-2 max-w-prose text-sm text-ink2">
            A connection problem or a recent update may have interrupted loading.
            Reload this page to try again.
          </p>
          <div className="mt-4">
            {/* Reload even when this URL has a hash; an anchor alone can stay in-document. */}
            <LinkButton
              href={this.props.reloadHref}
              onClick={(event) => {
                event.preventDefault()
                window.location.reload()
              }}
            >
              Reload page
            </LinkButton>
          </div>
        </section>
      )
    }
    return this.props.children
  }
}

/** Only replace the route content while loading or recovering. Keep the shell usable. */
export default function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  return (
    <PageErrorBoundary key={pathname} reloadHref={`${pathname}${search}${hash}`}>
      <Suspense
        fallback={<div className="py-12 text-center"><Spinner label="Opening page..." /></div>}
      >
        {children}
      </Suspense>
    </PageErrorBoundary>
  )
}
