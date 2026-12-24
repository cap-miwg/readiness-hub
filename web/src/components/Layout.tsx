import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Building2, FileText, GraduationCap, Home, LogOut, Menu, MessageSquare, Network, RefreshCw, Settings, Users, X } from 'lucide-react'
import clsx from 'clsx'
import type { MeResponse } from '@shared/contracts'
import { APP_NAME_FALLBACK, logout, useMeta, useOrgs } from '../api/client'
import { useDatasetSync } from '../api/useDatasetSync'
import { useAppearance } from '../lib/appearance'
import FeedbackModal from '../features/feedback/FeedbackModal'
import { orgScopeSearch, useOrgScope } from '../lib/urlState'
import AsOfChip, { chipStateOf } from './AsOfChip'
import BrandMark from './BrandMark'
import UnitSelector from './UnitSelector'
import { flattenOrgTree } from './charter'
import { Badge, Banner } from './ui'

/*
 * A persistent desktop rail keeps navigation stable while the toolbar carries
 * unit scope, data provenance, and account controls. Below lg, navigation moves
 * into a dismissible drawer and the unit picker becomes a full-height sheet.
 */

const NAV_ITEMS = [
  { path: '/', label: 'Home', icon: Home },
  { path: '/unit', label: 'Unit Overview', icon: Building2 },
  { path: '/seniors', label: 'Seniors', icon: Users },
  { path: '/cadets', label: 'Cadets', icon: GraduationCap },
  { path: '/reports', label: 'Reports', icon: FileText },
  { path: '/orgchart', label: 'Org Chart', icon: Network },
] as const

const ADMIN_ITEM = { path: '/admin', label: 'Admin' } as const

export const BUILD_VERSION: string =
  (import.meta.env.VITE_APP_VERSION as string | undefined) ?? 'dev'

function initialsOf(name: string, email: string): string {
  const src = (name.trim() || email).trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    const first = parts[0]?.[0] ?? ''
    const last = parts[parts.length - 1]?.[0] ?? ''
    return (first + last).toUpperCase()
  }
  return src.slice(0, 2).toUpperCase()
}

interface UserMenuProps {
  me: MeResponse
  onFeedback: () => void
  onLogout: () => void
  signingOut: boolean
}

function UserMenu({ me, onFeedback, onLogout, signingOut }: UserMenuProps) {
  const { scope } = useOrgScope()
  const scopeSearch = orgScopeSearch(scope)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // The trigger advertises aria-haspopup="menu", so what opens must BE one:
  // role="menu" over role="menuitem" rows, focus landing on the first item,
  // Up/Down and Home/End moving between items, and Escape closing while
  // handing focus back to the trigger instead of dropping it on <body>. This
  // is the keyboard model FilterMenu's popover already follows.
  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && e.target instanceof Node && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    if (items.length === 0) return
    const at = items.findIndex(el => el === document.activeElement)
    let next: number | null = null
    if (e.key === 'ArrowDown') next = at < 0 || at === items.length - 1 ? 0 : at + 1
    else if (e.key === 'ArrowUp') next = at <= 0 ? items.length - 1 : at - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    if (next === null) return
    e.preventDefault()
    items[next]?.focus()
  }

  // The trigger below takes the 44px floor on every layout that ships the
  // hamburger, but the menu it opens is the only route to Admin, Settings,
  // feedback and sign-out on those layouts, so its rows have to clear the
  // same floor or the fix stops at the roundel. py-1.5 on a 22.4px line box
  // yields 34.4px, so below lg the rows take `max-lg:min-h-11`, the same
  // idiom the sibling header controls use (UnitSelector, AsOfChip). Desktop
  // keeps its 34px rows: min-height only applies under the breakpoint.
  const itemClass =
    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-ink hover:bg-gray20 max-lg:min-h-11'

  return (
    <div ref={rootRef} className="relative shrink-0">
      {/* Law 2: a 32px roundel on the desktop bar, a 44px hit area on every
          layout that ships the hamburger (below lg), so tablets clear the
          touch floor too rather than only phones. */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="flex h-8 w-8 items-center justify-center rounded-full bg-symbol-20 font-display text-xs font-semibold text-symbol max-lg:h-11 max-lg:w-11 max-lg:text-sm"
      >
        {initialsOf(me.name, me.email)}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-lg border border-edge bg-paper p-2 shadow-raised">
          <div className="border-b border-hairline px-2 pb-2 pt-1.5">
            <div className="truncate text-sm font-semibold text-ink">{me.name || me.email}</div>
            <div className="truncate text-xs text-ink2">{me.email}</div>
            <div className="mt-1.5 flex items-center gap-2">
              <Badge tone={me.role === 'admin' ? 'blue' : 'slate'}>{me.role}</Badge>
              {me.authMode === 'dev' && <Badge tone="amber">dev auth</Badge>}
            </div>
          </div>
          <div ref={menuRef} role="menu" aria-label="Account" onKeyDown={onMenuKey} className="mt-1">
            {me.role === 'admin' && (
              <NavLink to={{ pathname: '/admin', search: scopeSearch }} role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
                <Settings className="h-4 w-4 text-ink2" aria-hidden />
                Admin
              </NavLink>
            )}
            <NavLink to={{ pathname: '/settings', search: scopeSearch }} role="menuitem" onClick={() => setOpen(false)} className={itemClass}>
              <Settings className="h-4 w-4 text-ink2" aria-hidden />
              Preferences
            </NavLink>
            <button
              type="button"
              role="menuitem"
              data-testid="feedback-open"
              onClick={() => {
                setOpen(false)
                onFeedback()
              }}
              className={itemClass}
            >
              <MessageSquare className="h-4 w-4 text-ink2" aria-hidden />
              Send feedback
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onLogout}
              disabled={signingOut}
              className={clsx(itemClass, 'disabled:opacity-50')}
            >
              <LogOut className="h-4 w-4 text-ink2" aria-hidden />
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function Layout({ me, children }: { me: MeResponse; children: ReactNode }) {
  const location = useLocation()
  useAppearance()
  const menuButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { setNavOpen(false) }, [location.pathname])
  const metaQ = useMeta()
  const orgsQ = useOrgs()
  const { scope, setOrgid, setDescendants } = useOrgScope()
  const [navOpen, setNavOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [dismissedVersionPrompt, setDismissedVersionPrompt] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  useEffect(() => {
    if (!navOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setNavOpen(false); menuButton.current?.focus() }
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [navOpen])

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const meta = metaQ.data
  useDatasetSync(meta?.dataRevision)
  const appName = meta?.appName || APP_NAME_FALLBACK
  const flatOrgs = useMemo(
    () => (orgsQ.data ? flattenOrgTree(orgsQ.data.tree) : []),
    [orgsQ.data],
  )

  // Scope reconciliation once the org tree is known. No orgid in the URL:
  // default to the viewer's home unit when it is in the tree (else fall
  // through to the anchor as before). An orgid that is not in the tree (unit
  // gone after a re-ingest, or a stale shared link): reset to the default so
  // the picker never renders an empty selection and pages never 404 against
  // a dead scope. -1 stays valid whenever the synthetic Unassigned node is in
  // the tree, because flattenOrgTree then includes it. Writes replace the
  // history entry: neither adjustment is a user navigation.
  useEffect(() => {
    if (!orgsQ.data) return
    const known = new Set(flatOrgs.map(o => o.orgid))
    if (scope.orgid === null) {
      if (me.homeOrgid !== undefined && known.has(me.homeOrgid)) {
        setOrgid(me.homeOrgid, { replace: true })
      }
    } else if (!known.has(scope.orgid)) {
      setOrgid(null, { replace: true })
    }
  }, [orgsQ.data, flatOrgs, scope.orgid, me.homeOrgid, setOrgid])

  const selectedOrgid = scope.orgid ?? orgsQ.data?.anchorOrgid ?? null
  const versionMismatch =
    !dismissedVersionPrompt &&
    meta !== undefined &&
    BUILD_VERSION !== 'dev' &&
    meta.appVersion !== BUILD_VERSION

  const scopeSearch = orgScopeSearch(scope)
  const drawerItems = me.role === 'admin' ? [...NAV_ITEMS, ADMIN_ITEM] : [...NAV_ITEMS]
  const chipState = meta !== undefined ? chipStateOf(meta, nowMs) : null
  // Below sm the bar is width-critical (see the header comments): a neutral
  // data-age dot moves into the drawer, a verdict stays on the bar and buys
  // its room from the brand mark, because on a 390px header an alert outranks
  // a logo.
  const chipVerdict = chipState === 'failed' || chipState === 'aging'

  const onLogout = async () => {
    setSigningOut(true)
    try {
      await logout()
    } finally {
      // Full reload clears all client cache regardless of logout outcome.
      window.location.href = '/login'
    }
  }

  return (
    <div className="min-h-screen bg-canvas pb-16 font-sans text-ink lg:pl-[216px]">
      <a href="#main-content" className="sr-only z-[100] rounded-md bg-symbol p-3 text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside aria-label="Workspace navigation" className="fixed inset-y-0 left-0 z-40 hidden w-[216px] flex-col border-r border-hairline bg-paper px-4 py-6 lg:flex">
        <div className="px-3 pb-7">
          <BrandMark className="mb-5 max-w-full" />
          <span className="block font-display text-[23px] font-semibold leading-tight text-ink">{appName}</span>
          <span className="mt-1 block text-xs text-ink2">Civil Air Patrol</span>
        </div>
        <nav aria-label="Primary" className="space-y-1">
          {NAV_ITEMS.map(item => (
            <NavLink key={item.path} to={{ pathname: item.path, search: scopeSearch }} end={item.path === '/'} className="rh-nav-link">
              <item.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.7} aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-hairline pt-4">
          {me.role === 'admin' && <NavLink to={{ pathname: '/admin', search: scopeSearch }} className="rh-nav-link"><Settings className="h-[18px] w-[18px]" aria-hidden />Admin</NavLink>}
          <NavLink to={{ pathname: '/settings', search: scopeSearch }} className="rh-nav-link"><Settings className="h-[18px] w-[18px]" aria-hidden />Preferences</NavLink>
          <button type="button" className="rh-nav-link w-full" onClick={() => setFeedbackOpen(true)}><MessageSquare className="h-[18px] w-[18px]" aria-hidden />Send feedback</button>
        </div>
      </aside>
      <header className="sticky top-0 z-40 border-b border-hairline bg-paper">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-4 sm:px-6 lg:gap-4">
          <button
            type="button"
            onClick={() => setNavOpen(v => !v)}
            aria-expanded={navOpen}
            aria-controls="nav-drawer"
            aria-label="Menu"
            ref={menuButton}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink hover:bg-gray20 lg:hidden"
          >
            {navOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </button>

          {/* Phones cannot carry the full lockup: the mounted mark renders
              135px wide at h-7, which left the wordmark truncated to noise
              and pushed the account button 25px off a 390px viewport. Below
              sm the mark alone stands in for the brand, capped so it never
              crowds the scope + account cluster, and it yields entirely when
              the data-age chip is carrying a verdict. The link's aria-label
              still announces the app name either way. The mark itself is a
              28px graphic, which left "go home" as a 28px-tall target on the
              layouts that enforce 44px everywhere else, so the link (not the
              mark: scaling the logo would crowd the cluster the cap exists to
              protect) takes the floor vertically below lg. It is height-only,
              so the 390px bar keeps its width. When the chip carries a verdict
              the whole link yields, not just the mark: hiding only the mark
              left the wordmark also hidden below sm, so the anchor collapsed to
              zero width while staying in the tab order, an invisible target a
              keyboard user could land on but never see or click. */}
          <NavLink
            to={{ pathname: '/', search: scopeSearch }}
            className={clsx(
              'flex min-w-0 items-center gap-2.5 max-lg:min-h-11 lg:hidden',
              chipVerdict && 'max-sm:hidden',
            )}
            aria-label={`${appName} home`}
          >
            <BrandMark className="max-sm:max-w-[88px]" />
            <span className="truncate font-display text-base font-bold text-ink max-sm:hidden">
              {appName}
            </span>
          </NavLink>

          <div className="hidden min-w-0 items-center gap-3 lg:flex">
            <span className="kicker text-ink2">Workspace</span>
            <span className="text-hairline" aria-hidden>/</span>
            <span className="text-sm font-medium text-ink">{NAV_ITEMS.find(item => item.path === location.pathname)?.label ?? (location.pathname === '/admin' ? 'Administration' : 'Preferences')}</span>
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            <UnitSelector
              tree={orgsQ.data?.tree}
              loading={orgsQ.isPending}
              error={orgsQ.error ? orgsQ.error.message : null}
              selectedOrgid={selectedOrgid}
              descendants={scope.descendants}
              onSelect={orgid => setOrgid(orgid)}
              onDescendantsChange={setDescendants}
            />
            {/* Below lg the chip collapses to its dot (tap = same popover);
                the full line stays available in the drawer. Below sm a 44px
                dot no longer fits beside a 44px scope control and a 44px
                account button, so on phones the chip moves into the drawer,
                which already prints the whole data-age line. The one
                exception is a verdict: aging or failed keeps its AF-yellow /
                scarlet mark on the bar, because a verdict the user has to
                open a drawer to find is not a verdict. */}
            <div className="hidden lg:block">
              <AsOfChip meta={meta} pending={metaQ.isPending} nowMs={nowMs} />
            </div>
            <div className={clsx('lg:hidden', !chipVerdict && 'max-sm:hidden')}>
              <AsOfChip meta={meta} pending={metaQ.isPending} nowMs={nowMs} compact />
            </div>
            <UserMenu
              me={me}
              onFeedback={() => setFeedbackOpen(true)}
              onLogout={() => void onLogout()}
              signingOut={signingOut}
            />
          </div>
        </div>

        {navOpen && (
          <div id="nav-drawer" className="border-t border-hairline bg-paper px-4 pb-6 lg:hidden">
            <nav aria-label="Primary, mobile" className="flex flex-col">
              {drawerItems.map(item => (
                <NavLink
                  key={item.path}
                  to={{ pathname: item.path, search: scopeSearch }}
                  end={item.path === '/'}
                  onClick={() => setNavOpen(false)}
                  className={({ isActive }) =>
                    clsx(
                      'border-b border-hairline py-3 font-display text-base',
                      isActive ? 'font-semibold text-symbol' : 'font-medium text-ink',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="pt-3 text-sm">
              <div className="truncate font-semibold text-ink">{me.name || me.email}</div>
              <div className="truncate text-xs text-ink2">
                {me.email} ({me.role})
              </div>
              {/* The real chip, not a static echo of it: the drawer is where
                  the data-age line lives below lg, so it carries the same
                  control the desktop bar does and "About the data" stays one
                  tap away on a phone. */}
              <AsOfChip meta={meta} pending={metaQ.isPending} nowMs={nowMs} className="mt-2" />
            </div>

            <div className="mt-2 flex flex-col">
              <NavLink
                to={{ pathname: '/settings', search: scopeSearch }}
                onClick={() => setNavOpen(false)}
                className="flex items-center gap-2 border-t border-hairline py-3 text-sm font-medium text-ink"
              >
                <Settings className="h-4 w-4 text-ink2" aria-hidden />
                Preferences
              </NavLink>
              <button
                type="button"
                onClick={() => {
                  setNavOpen(false)
                  setFeedbackOpen(true)
                }}
                className="flex items-center gap-2 border-t border-hairline py-3 text-left text-sm font-medium text-ink"
              >
                <MessageSquare className="h-4 w-4 text-ink2" aria-hidden />
                Send feedback
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                disabled={signingOut}
                className="flex items-center gap-2 border-t border-hairline py-3 text-left text-sm font-medium text-ink disabled:opacity-50"
              >
                <LogOut className="h-4 w-4 text-ink2" aria-hidden />
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>
            </div>
          </div>
        )}
      </header>

      {me.authMode === 'dev' && (
        <div className="mx-auto max-w-[1400px] px-4 pt-3 sm:px-6 lg:px-8">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink2" role="status">
            <span className="rounded border border-hairline bg-paper px-2 py-1 font-semibold">Local preview</span>
            Development sign-in is active. Not for production use.
          </p>
        </div>
      )}

      {metaQ.isError && (
        <div className="mx-auto max-w-[1400px] px-4 pt-3 sm:px-6 lg:px-8">
          <Banner kind="warn" action={
            <button type="button" onClick={() => void metaQ.refetch()} disabled={metaQ.isFetching}
              className="min-h-11 px-3 text-sm font-semibold text-symbol disabled:opacity-50">
              {metaQ.isFetching ? 'Checking…' : 'Retry data status'}
            </button>
          }>
            Data status could not be checked. Displayed figures may be out of date.
          </Banner>
        </div>
      )}

      {versionMismatch && meta && (
        <div className="mx-auto max-w-[1400px] px-4 pt-3 sm:px-6 lg:px-8">
          <Banner
            kind="info"
            action={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-symbol px-2.5 py-1 text-xs font-semibold text-paper hover:opacity-90"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden /> Reload
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedVersionPrompt(true)}
                  className="rounded-md px-2 py-1 text-xs font-semibold text-symbol hover:bg-gray20"
                >
                  Later
                </button>
              </div>
            }
          >
            A newer version is available (you are on {BUILD_VERSION}, the server is on{' '}
            {meta.appVersion}). Reload to update.
          </Banner>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1400px] px-4 pb-6 pt-6 sm:px-6 lg:px-8 lg:pt-8">{children}</main>

      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  )
}
