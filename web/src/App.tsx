import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { MemberRecord } from '@shared/recordContracts'
import { apiFetch, ApiError, setUnauthorizedHandler } from './api/client'
import { ArtDefs } from './art/Ribbon'
import { CadetPage } from './me/CadetPage'
import { SeniorPage } from './me/SeniorPage'
import { Masthead } from './shell/Masthead'

export default function App() {
  const [out, setOut] = useState(false)
  const as = new URLSearchParams(window.location.search).get('as')
  useEffect(() => { setUnauthorizedHandler(() => setOut(true)); return () => setUnauthorizedHandler(null) }, [])
  return <><ArtDefs />{as && /^\d{6}$/.test(as) ? <OpenAs capid={as} /> : out ? <SignIn /> : <Me />}</>
}

/** Local preview link (?as=CAPID). The server refuses it unless AUTH_MODE is dev. */
function OpenAs({ capid }: { capid: string }) {
  useEffect(() => { void apiFetch('/auth/dev/login', { method: 'POST', body: { email: `${capid}@miwg.cap.gov` }, skipAuthRedirect: true }).finally(() => window.location.replace('/')) }, [capid])
  return null
}

function Me() {
  const q = useQuery<MemberRecord, ApiError>({ queryKey: ['record'], queryFn: () => apiFetch('/api/record') })
  if (q.isPending) return <div className="plain"><Masthead /><p role="status">Opening your record…</p></div>
  if (q.isError) return <div className="plain"><Masthead /><h1>We couldn’t open your record</h1><p>{q.error.message}</p></div>
  return q.data.cadet ? <CadetPage r={q.data} /> : <SeniorPage r={q.data} />
}

function SignIn() {
  const [capid, setCapid] = useState('')
  return (
    <div className="plain">
      <Masthead />
      <h1>Sign in</h1>
      <form onSubmit={e => { e.preventDefault(); void apiFetch('/auth/dev/login', { method: 'POST', body: { email: `${capid}@miwg.cap.gov` }, skipAuthRedirect: true }).then(() => window.location.assign('/')) }}>
        <label htmlFor="capid">CAP ID (local preview)</label>
        <input id="capid" inputMode="numeric" value={capid} onChange={e => setCapid(e.target.value)} />
        <button>Open my record</button>
      </form>
    </div>
  )
}
