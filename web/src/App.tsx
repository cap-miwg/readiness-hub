import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { MemberRecord } from '@shared/recordContracts'
import { apiFetch, ApiError, setUnauthorizedHandler } from './api/client'
import { ArtDefs } from './art/Ribbon'
import { CadetPage } from './me/CadetPage'
import { SeniorPage } from './me/SeniorPage'
import { SignIn } from './shell/SignIn'
import { Masthead } from './shell/Masthead'
import { Plain } from './shell/Plain'
import { CadetsPage } from './unit/CadetsPage'
import { MissionsPage } from './unit/MissionsPage'
import { SeniorsPage } from './unit/SeniorsPage'
import { SquadronPage } from './unit/SquadronPage'
import { StaffPage } from './unit/StaffPage'

const ReportsPage = lazy(() => import('./reports/ReportsPage').then(m => ({ default: m.ReportsPage })))
const AdminPage = lazy(() => import('./admin/AdminPage').then(m => ({ default: m.AdminPage })))
const HelpPage = lazy(() => import('./shell/HelpPage').then(m => ({ default: m.HelpPage })))

const TRIED = 'hub.signin'
/** Straight to Google and back to this page, once. If that just happened and it didn't stick, show the door instead of going around again. */
export function startSignIn(now = Date.now()): boolean {
  try {
    if (now - Number(sessionStorage.getItem(TRIED) ?? 0) < 60_000) return false
    sessionStorage.setItem(TRIED, String(now))
  } catch { return false }
  window.location.replace(`/auth/login?to=${encodeURIComponent(window.location.pathname + window.location.search)}`)
  return true
}
function ToSignIn() {
  const [going] = useState(() => startSignIn())
  return going ? <Plain title="">Signing you in…</Plain> : <SignIn />
}

export default function App() {
  const [out, setOut] = useState(false)
  const { pathname, hash } = useLocation()
  useEffect(() => { setUnauthorizedHandler(() => setOut(true)); return () => setUnauthorizedHandler(null) }, [])
  useEffect(() => { if (!hash) window.scrollTo(0, 0) }, [pathname, hash])
  const as = new URLSearchParams(window.location.search).get('as')
  if (as && /^\d{6}$/.test(as)) return <OpenAs capid={as} />
  if (pathname === '/login') return <SignIn />
  if (out) return <ToSignIn />
  const soon = (el: ReactNode) => <Suspense fallback={<Plain title="Opening…" />}>{el}</Suspense>
  return (
    <>
      <ArtDefs />
      {/* One menu for the whole visit, so it never blinks or closes while a page loads. */}
      <Masthead />
      <Routes>
        <Route path="/" element={<Member />} />
        <Route path="/m/:capid" element={<Member />} />
        <Route path="/unit/:orgid" element={<SquadronPage />} />
        <Route path="/unit/:orgid/cadets" element={<CadetsPage />} />
        <Route path="/unit/:orgid/seniors" element={<SeniorsPage />} />
        <Route path="/unit/:orgid/missions" element={<MissionsPage />} />
        <Route path="/unit/:orgid/staff" element={<StaffPage />} />
        <Route path="/reports" element={soon(<ReportsPage />)} />
        <Route path="/reports/:id" element={soon(<ReportsPage />)} />
        <Route path="/admin" element={soon(<AdminPage />)} />
        <Route path="/help" element={soon(<HelpPage />)} />
        <Route path="*" element={<Plain title="That page isn’t here">Use the menu above to find your way.</Plain>} />
      </Routes>
    </>
  )
}

/** Local preview link (?as=CAPID). The server refuses it unless AUTH_MODE is dev. */
function OpenAs({ capid }: { capid: string }) {
  useEffect(() => { void apiFetch('/auth/dev/login', { method: 'POST', body: { email: `${capid}@miwg.cap.gov` }, skipAuthRedirect: true }).finally(() => window.location.replace(window.location.pathname)) }, [capid])
  return null
}

/** My page, or anyone else's. */
function Member() {
  const { capid } = useParams()
  const q = useQuery<MemberRecord, ApiError>({ queryKey: ['record', capid ?? 'me'], queryFn: () => apiFetch(capid ? `/api/record/${capid}` : '/api/record') })
  useEffect(() => { document.title = q.data ? `${q.data.member.self ? 'My page' : `${q.data.member.grade} ${q.data.member.last}`} · Readiness Hub` : 'Readiness Hub' }, [q.data])
  if (q.isPending) return <Plain title="">Opening the record…</Plain>
  if (q.isError) return q.error.status === 404 && !capid
    ? <Plain title="We couldn’t match your sign-in to a member">Your account isn’t tied to a CAP ID in the current records. You can still use the menu to look up your squadron or find a member.</Plain>
    : q.error.status === 404 || q.error.status === 400
      ? <Plain title="That member isn’t in these records">They may have moved to another wing or let their membership lapse. Use Find a member in the menu to look by name.</Plain>
      : <Plain title="We couldn’t open that record" onRetry={() => void q.refetch()}>{q.error.message}</Plain>
  return q.data.cadet ? <CadetPage key={q.data.member.capid} r={q.data} /> : <SeniorPage key={q.data.member.capid} r={q.data} />
}
