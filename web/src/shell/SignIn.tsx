import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../api/client'
import { Aircraft } from '../art/Aircraft'
import { ArtDefs } from '../art/Ribbon'
import { Clouds } from '../me/Climb'
import { Logo } from './Masthead'

/** The door. Google in production; a CAP ID box only when the server runs in local preview mode. */
export function SignIn() {
  const dev = useQuery({ queryKey: ['dev'], retry: false, queryFn: () => apiFetch('/auth/dev/users', { skipAuthRedirect: true }).then(() => true, () => false) })
  const [capid, setCapid] = useState('')
  const wrong = new URLSearchParams(window.location.search).get('error') === 'domain'
  return (
    <div className="sky signin"><ArtDefs />
      <svg className="backdrop" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden><Clouds W={1440} H={900} /><path d="M-20 800Q500 760 1010 420" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray="2 13" strokeLinecap="round" /><Aircraft x={1090} y={350} width={400} angle={-20} /></svg>
      <main className="wrap" id="main">
        <Logo />
        <h1>Readiness Hub</h1>
        <p className="sub">See where you stand, what comes next, and how to help the person beside you.</p>
        {wrong && <p className="note" role="alert">That account isn’t a wing account. If your browser is signed in to more than one Google account, choose the one that ends in your wing’s address.</p>}
        {dev.data === false && <a className="btn big" href="/auth/login">Sign in with your wing Google account</a>}
        {dev.data === true && (
          <form onSubmit={e => { e.preventDefault(); void apiFetch('/auth/dev/login', { method: 'POST', body: { email: /@/.test(capid) ? capid : `${capid}@miwg.cap.gov` }, skipAuthRedirect: true }).then(() => window.location.assign('/')) }}>
            <label htmlFor="capid">CAP ID, or admin@example.org for the admin view</label>
            <div className="row"><input id="capid" value={capid} onChange={e => setCapid(e.target.value)} required /><button className="btn">Open</button></div>
            <p className="hint">Local preview: no password, this computer only.</p>
          </form>
        )}
      </main>
    </div>
  )
}
