import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch, useMe } from '../api/client'

interface Person { capid: number; fullName: string }

/** The official white CAP logo, untouched, on Symbol Blue. */
export function Logo() {
  const [missing, setMissing] = useState(false)
  if (missing) return <span className="logo-words">Civil Air Patrol</span>
  return <img className="logo" src="/brand/logo-white" alt="Civil Air Patrol, U.S. Air Force Auxiliary" onError={() => setMissing(true)} />
}

export function Masthead() {
  const me = useMe()
  return (
    <header className="masthead">
      <Logo />
      <span className="app-name">Readiness Hub</span>
      {me.data?.authMode === 'dev' && me.data.homeOrgid !== undefined && <Preview orgid={me.data.homeOrgid} email={me.data.email} />}
    </header>
  )
}

/** Local preview only: look through any squadron member's eyes. */
function Preview({ orgid, email }: { orgid: number; email: string }) {
  const people = useQuery({
    queryKey: ['preview', orgid],
    queryFn: async () => {
      const [c, s] = await Promise.all([apiFetch<{ rows: Person[] }>(`/api/orgs/${orgid}/cadets`), apiFetch<{ rows: Person[] }>(`/api/orgs/${orgid}/seniors`)])
      return { cadets: c.rows, seniors: s.rows }
    },
  })
  if (!people.data) return null
  const go = async (capid: string) => {
    await apiFetch('/auth/dev/login', { method: 'POST', body: { email: `${capid}@miwg.cap.gov` } })
    window.location.assign('/')
  }
  const opt = (p: Person) => <option key={p.capid} value={p.capid}>{p.fullName}</option>
  return (
    <label className="preview">
      <span>Preview as</span>
      <select id="preview-as" value={email.split('@')[0]} onChange={e => void go(e.target.value)}>
        <optgroup label="Seniors">{people.data.seniors.map(opt)}</optgroup>
        <optgroup label="Cadets">{people.data.cadets.map(opt)}</optgroup>
      </select>
    </label>
  )
}
