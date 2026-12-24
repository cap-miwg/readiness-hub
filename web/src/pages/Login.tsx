import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { LogIn, User } from 'lucide-react'
import {
  APP_NAME_FALLBACK,
  devLogin,
  fetchDevUsers,
  queryKeys,
  useMe,
  type DevUser,
} from '../api/client'
import BrandMark from '../components/BrandMark'
import { Badge, Banner, Button, Card, LinkButton, Spinner } from '../components/ui'

/**
 * Maps the ?error= code the auth callback redirects with to a readable
 * message. Unknown codes render as text (React-escaped), truncated.
 */
function loginErrorMessage(code: string): string {
  switch (code) {
    case 'domain':
    case 'domain_not_allowed':
    case 'hd_mismatch':
    case 'consumer_account':
    case 'no_hd':
      return 'That Google account is not in an allowed domain. Sign in with your CAP Google Workspace account, not a personal Gmail account.'
    case 'oauth':
    case 'oauth_failed':
    case 'callback':
      return 'Google sign-in did not complete. Try again.'
    case 'session':
    case 'expired':
      return 'Your session expired. Sign in again.'
    default:
      return `Sign-in failed: ${code.slice(0, 120)}`
  }
}

type Probe =
  | { state: 'loading' }
  | { state: 'google' }
  | { state: 'dev'; users: DevUser[] }
  | { state: 'unreachable' }

export default function Login() {
  const meQ = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const errorParam = params.get('error')

  const [probe, setProbe] = useState<Probe>({ state: 'loading' })
  const [probeAttempt, setProbeAttempt] = useState(0)
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [devError, setDevError] = useState<string | null>(null)
  const [memberInput, setMemberInput] = useState('')

  useEffect(() => {
    let cancelled = false
    setProbe({ state: 'loading' })
    fetchDevUsers()
      .then(users => {
        if (cancelled) return
        setProbe(users === null ? { state: 'google' } : { state: 'dev', users })
      })
      .catch(() => {
        if (!cancelled) setProbe({ state: 'unreachable' })
      })
    return () => {
      cancelled = true
    }
  }, [probeAttempt])

  if (meQ.data) return <Navigate to="/" replace />

  const onDevLogin = async (email: string) => {
    setPendingEmail(email)
    setDevError(null)
    try {
      await devLogin(email)
      await queryClient.invalidateQueries({ queryKey: queryKeys.me })
      navigate('/', { replace: true })
    } catch (err) {
      setDevError(err instanceof Error ? err.message : 'Sign-in failed')
      setPendingEmail(null)
    }
  }

  // Dev-only "preview as a member": send the typed email as-is, or, when the
  // input is a bare CAPID number, append the workspace domain the app already
  // knows (the quick-pick users' domain; My Progress resolves on the CAPID
  // local part, so the exact domain does not affect matching).
  const onPreviewMember = async () => {
    const raw = memberInput.trim()
    if (raw === '') {
      setDevError('Enter a member email or CAPID.')
      return
    }
    const domain =
      (probe.state === 'dev' ? probe.users[0]?.email.split('@')[1] : undefined) ?? 'example.org'
    const email = /^\d{1,9}$/.test(raw) ? `${raw}@${domain}` : raw
    await onDevLogin(email)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-5 py-10 sm:px-8">
      <div className="grid w-full max-w-5xl items-center gap-8 lg:grid-cols-2 lg:gap-16">
        <div className="text-center lg:text-left">
          <div className="mb-6 flex justify-center lg:justify-start">
            <BrandMark className="h-10 w-auto max-w-[220px]" />
          </div>
          <h1 className="rh-page-title">
            {APP_NAME_FALLBACK}
          </h1>
          <p className="mt-3 max-w-md text-lg leading-relaxed text-ink2">A clear view of your people, their progress, and the next steps for your unit.</p>
          <div className="mt-8 hidden border-t border-hairline pt-6 lg:block">
            <p className="kicker text-ink2">Civil Air Patrol</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-ink2">Review readiness. Plan training. Follow through on the details that keep a unit moving.</p>
          </div>
        </div>

        <Card>
          {errorParam && <Banner kind="error" className="mb-4">{loginErrorMessage(errorParam)}</Banner>}

          {(probe.state === 'loading' || meQ.isPending) && (
            <div className="flex justify-center py-8">
              <Spinner label="Checking sign-in options..." />
            </div>
          )}

          {probe.state === 'unreachable' && !meQ.isPending && (
            <div className="space-y-3">
              <Banner kind="error">
                Could not reach the server to determine sign-in options. Check that the app service
                is running, then try again.
              </Banner>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={() => setProbeAttempt(n => n + 1)}
              >
                Try again
              </Button>
            </div>
          )}

          {probe.state === 'google' && !meQ.isPending && (
            <div className="space-y-4 py-2 text-center">
              <LinkButton
                variant="primary"
                size="lg"
                href="/auth/login"
                className="w-full gap-2 py-2.5 font-display"
              >
                <LogIn className="h-5 w-5" aria-hidden />
                Continue with Google
              </LinkButton>
              <p className="text-xs text-ink2">
                Access is limited to this deployment's allowed Google Workspace domains (for
                example, your wing's cap.gov domain). Personal Gmail accounts cannot sign in. If
                you have multiple Google accounts, pick your CAP account in the Google chooser.
              </p>
            </div>
          )}

          {probe.state === 'dev' && !meQ.isPending && (
            <div className="space-y-3">
              <Banner kind="warn">Development auth mode: pick a test user.</Banner>
              {devError && <Banner kind="error">{devError}</Banner>}
              {probe.users.length === 0 ? (
                <Banner kind="error">
                  The server is in dev auth mode but /auth/dev/users returned no users. Check
                  DEV_USERS configuration.
                </Banner>
              ) : (
                <ul className="divide-y divide-hairline rounded-md border border-hairline">
                  {probe.users.map(u => (
                    <li key={u.email}>
                      <button
                        type="button"
                        disabled={pendingEmail !== null}
                        onClick={() => void onDevLogin(u.email)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray20 disabled:opacity-50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray20">
                          <User className="h-4 w-4 text-ink2" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">
                            {u.name || u.email}
                          </span>
                          <span className="block truncate text-xs text-ink2">{u.email}</span>
                        </span>
                        {u.role && <Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role}</Badge>}
                        {pendingEmail === u.email && <Spinner />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-2 border-t border-hairline pt-3">
                <label htmlFor="dev-preview-member" className="block text-xs font-semibold text-ink">
                  Preview as a member
                </label>
                <p className="text-xs text-ink2">
                  Dev only: enter a member's CAPID or email to sign in as them and preview their My
                  Progress on real data.
                </p>
                <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (pendingEmail === null && memberInput.trim()) void onPreviewMember() }}>
                  <input
                    id="dev-preview-member"
                    data-testid="dev-login-member-input"
                    type="text"
                    value={memberInput}
                    onChange={e => setMemberInput(e.target.value)}
                    disabled={pendingEmail !== null}
                    placeholder="CAPID or full email"
                    className="min-w-0 flex-1 rounded-md border border-hairline bg-paper px-3 py-1.5 text-sm text-ink placeholder:text-ink2 focus:border-symbol focus:outline-none disabled:opacity-50"
                  />
                  <Button
                    variant="primary"
                    className="shrink-0"
                    data-testid="dev-login-member-submit"
                    disabled={pendingEmail !== null || memberInput.trim() === ''}
                    type="submit"
                  >
                    Sign in
                  </Button>
                </form>
              </div>
            </div>
          )}
        </Card>
      </div>
    </main>
  )
}
