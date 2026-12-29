import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AdminAnnouncementsResponse, AdminFeedbackResponse, AdoptionResponse, AuditResponse, FeedbackNote, IngestResponse, IngestRunSummary, MetaResponse, UsageResponse } from '@shared/contracts'
import { apiFetch, ApiError, useMe } from '../api/client'
import { plural } from '../lib'
import { Sheet } from '../me/Details'
import { Section } from '../me/shared'
import { Page } from '../shell/Page'
import { Plain } from '../shell/Plain'
import { useOrgs } from '../unit/useBoard'

const when = (iso: string | null) => {
  if (!iso) return 'never'
  const d = new Date(iso)
  return `${d.getDate()} ${d.toLocaleString('en-US', { month: 'short' })} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
}
const DID: Record<string, string> = { 'admin.feedback.handled': 'Handled a note', 'admin.feedback.reopened': 'Opened a note again', 'auth.login': 'Signed in', 'auth.logout': 'Signed out', 'auth.login.rejected': 'Sign-in refused', 'auth.sessions.revoke_all': 'Signed everyone out' }

export function AdminPage() {
  const me = useMe()
  if (me.data && me.data.role !== 'admin') return <Plain title="Admin is for the people who run the Hub">If that should be you, ask your wing’s IT team.</Plain>
  if (!me.data) return <Plain title="">Opening…</Plain>
  return (
    <Page asOf={null}><div className="coat short"><div className="wrap hero wide"><div className="hero-copy"><h1>Run the Hub</h1><p className="sub">Load records, post a notice, and see how it’s being used.</p></div></div></div>
      <Data allowed={me.data.ingestAllowed !== false} /><Heard /><Announce /><Usage /><Accounts /><Log /></Page>
  )
}

function Data({ allowed }: { allowed: boolean }) {
  const qc = useQueryClient()
  const meta = useQuery<MetaResponse>({ queryKey: ['meta'], queryFn: () => apiFetch('/api/meta') })
  const runs = useQuery<{ runs: IngestRunSummary[] }>({ queryKey: ['runs'], queryFn: () => apiFetch('/api/admin/runs') })
  const file = useRef<HTMLInputElement>(null)
  const [force, setForce] = useState(false), [pct, setPct] = useState<number | null>(null)
  const done = () => { setPct(null); void qc.invalidateQueries() }
  const up = useMutation<IngestResponse, ApiError, File>({ onSettled: done, mutationFn: f => new Promise((ok, no) => {
    const form = new FormData(); form.append('file', f, f.name)
    const x = new XMLHttpRequest(); x.open('POST', `/api/admin/ingest${force ? '?force=1' : ''}`); x.setRequestHeader('x-rh-csrf', '1')
    x.upload.onprogress = e => { if (e.lengthComputable) setPct(Math.round((e.loaded / e.total) * 100)) }
    x.onload = () => { let b: { error?: string } = {}; try { b = JSON.parse(x.responseText) as typeof b } catch { /* not JSON */ } if (x.status < 300) ok(b as unknown as IngestResponse); else no(new ApiError(x.status, b.error ?? 'The load failed.')) }
    x.onerror = () => no(new ApiError(0, 'Lost the connection.')); x.send(form)
  }) })
  const pull = useMutation<IngestResponse, ApiError, void>({ onSettled: done, mutationFn: () => apiFetch(`/api/admin/ingest/fetch${force ? '?force=1' : ''}`, { method: 'POST' }) })
  const busy = up.isPending || pull.isPending
  const err = up.error ?? pull.error
  return (
    <Section title="Records" lead={meta.data && `${plural(meta.data.memberCount, 'member')} in ${plural(meta.data.orgCount, 'unit')}, from the CAPWATCH extract of ${when(meta.data.downloadDate)}.`}>
      <div className="two even"><div>
        <h3>Load a CAPWATCH file</h3><p>Download the ZIP from eServices and choose it here. The current records stay up until the new ones are checked and ready.</p>
        <input ref={file} type="file" accept=".zip" id="zip" className="vh" aria-label="CAPWATCH ZIP file" tabIndex={-1} onChange={e => { const f = e.target.files?.[0]; if (f) up.mutate(f); e.target.value = '' }} />
        <div className="row"><button type="button" className="btn" disabled={busy || !allowed} onClick={() => file.current?.click()}>Choose the ZIP</button><button type="button" className="btn quiet" disabled={busy || !allowed} onClick={() => pull.mutate()}>Get it from eServices now</button></div>
        <label className="switch dark"><input id="force" type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />Load even if the file looks much smaller than last time</label>
        <p role="status">{busy ? (pct !== null && pct < 100 ? `Uploading, ${pct}%` : 'Reading and checking the records…') : up.isSuccess || pull.isSuccess ? 'New records are live.' : ''}</p>{err && <p role="alert" className="err">{err.message}</p>}
      </div><div>
        <h3>Recent loads</h3><p>{meta.data?.ingestSchedule ? 'A nightly pull from eServices is on.' : 'The nightly pull from eServices is off. Turn it on in the server settings.'}</p>
        <ul className="log">{runs.data?.runs.slice(0, 6).map(r => <li key={r.id}><b className={r.status === 'succeeded' ? 'good' : 'bad'}>{r.status === 'succeeded' ? 'Loaded' : r.status === 'running' ? 'Running' : 'Failed'}</b> {when(r.startedAt)}<span>{r.error ?? r.source}</span></li>)}</ul>
      </div></div>
    </Section>
  )
}

function Announce() {
  const qc = useQueryClient()
  const list = useQuery<AdminAnnouncementsResponse>({ queryKey: ['admin-announcements'], queryFn: () => apiFetch('/api/admin/announcements') })
  const again = () => { void qc.invalidateQueries({ queryKey: ['admin-announcements'] }); void qc.invalidateQueries({ queryKey: ['announcements'] }) }
  const add = useMutation<unknown, ApiError, { title: string; body: string; endsAt: string | null }>({ mutationFn: b => apiFetch('/api/admin/announcements', { method: 'POST', body: b }), onSuccess: again })
  const del = useMutation<unknown, ApiError, number>({ mutationFn: id => apiFetch(`/api/admin/announcements/${id}`, { method: 'DELETE' }), onSuccess: again })
  return (
    <Section title="Notices" lead="A short note at the top of everyone’s page.">
      <div className="two even">
        <form onSubmit={e => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el); add.mutate({ title: String(f.get('title')), body: String(f.get('body')), endsAt: String(f.get('ends')) || null }, { onSuccess: () => el.reset() }) }}>
          <label htmlFor="an-t">Headline</label><input id="an-t" name="title" required maxLength={120} /><label htmlFor="an-b">Message</label><textarea id="an-b" name="body" required maxLength={2000} rows={3} /><label htmlFor="an-e">Take it down after (optional)</label><input id="an-e" name="ends" type="date" />
          <button className="btn" disabled={add.isPending}>Post it</button>{add.error && <p role="alert" className="err">{add.error.message}</p>}
        </form>
        <ul className="log">{list.data?.announcements.filter(a => !a.archived).map(a => <li key={a.id}><b>{a.title}</b><span>{a.body}</span><button type="button" className="link" onClick={() => del.mutate(a.id)}>Take it down</button></li>)}{list.data?.announcements.length === 0 && <li>Nothing posted.</li>}</ul>
      </div>
    </Section>
  )
}

const ABOUT: Record<string, string> = { bug: 'Something wrong', feature: 'An idea', question: 'A question' }
const PROJECT = 'https://github.com/cap-miwg/readiness-hub'
/** The project's public form with the cleaned note filled in. Nothing is posted until someone presses Create there. */
export function publicForm(f: Pick<FeedbackNote, 'category' | 'shared'>, version: string | undefined): string {
  const q = new URLSearchParams({ title: f.shared.title.slice(0, 200) }), text = f.shared.body.slice(0, 3000)
  if (f.category === 'bug') { q.set('template', 'broken.yml'); q.set('what', text); if (version) q.set('version', version) }
  else if (f.category === 'feature') { q.set('template', 'idea.yml'); q.set('what', text) }
  else q.set('body', text)
  return `${PROJECT}/issues/new?${q}`
}

/** What people sent from the link at the bottom of every page. */
function Heard() {
  const qc = useQueryClient()
  const q = useQuery<AdminFeedbackResponse>({ queryKey: ['admin-feedback'], queryFn: () => apiFetch('/api/admin/feedback') })
  const meta = useQuery<MetaResponse>({ queryKey: ['meta'], queryFn: () => apiFetch('/api/meta') })
  const mark = useMutation<unknown, ApiError, { id: number; handled: boolean }>({ mutationFn: ({ id, handled }) => apiFetch(`/api/admin/feedback/${id}/handled`, { method: 'POST', body: { handled } }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ['admin-feedback'] }); void qc.invalidateQueries({ queryKey: ['me'] }) } })
  const [old, setOld] = useState(false), [share, setShare] = useState<FeedbackNote | null>(null)
  if (!q.data) return null
  const open = q.data.feedback.filter(f => f.handledAt === null), handled = q.data.feedback.filter(f => f.handledAt !== null), hub = q.data.github
  const row = (f: FeedbackNote) => (
    <li key={f.id}><b>{f.title}</b> {ABOUT[f.category] ?? 'Other'}, {when(f.at)}<span className="said">{f.body}</span><span>{f.name}, <a href={`mailto:${f.email}?subject=${encodeURIComponent(`Readiness Hub: ${f.title}`)}`}>{f.email}</a>{f.handledAt && `. Handled ${when(f.handledAt)}`}</span>
      <div className="row acts"><button type="button" className="link" disabled={mark.isPending} onClick={() => mark.mutate({ id: f.id, handled: f.handledAt === null })}>{f.handledAt === null ? 'Mark it handled' : 'Open it again'}</button>
        {f.issueUrl && <a href={f.issueUrl} target="_blank" rel="noreferrer">See it on GitHub</a>}<button type="button" className="link" onClick={() => setShare(f)}>Share it publicly</button></div></li>
  )
  return (
    <Section tone="tint" title="What people told us" lead={open.length > 0 ? `${plural(open.length, 'note')} to look at.` : 'Nothing waiting. Notes sent from the bottom of any page land here.'}>
      {hub?.problem && <p role="alert" className="err">Copies aren’t reaching GitHub: {hub.problem}. The notes are safe here, and the Hub keeps trying.</p>}
      {mark.error && <p role="alert" className="err">{mark.error.message}</p>}
      {open.length > 0 && <ul className="log notes">{open.map(row)}</ul>}
      {handled.length > 0 && (old ? <><h3 className="done">Handled</h3><ul className="log notes">{handled.map(row)}</ul></> : <button type="button" className="btn quiet" onClick={() => setOld(true)}>Show {handled.length} handled</button>)}
      <p className="cap">{hub?.repo ? <>A copy without names goes to <a href={`https://github.com/${hub.repo}/issues`}>{hub.repo}</a>, which is private. Closing it there marks it handled here.</> : <>These stay on this server. <a href={`${PROJECT}/blob/main/docs/DEPLOYMENT.md#get-notes-on-github`}>The Hub can also copy them to a private GitHub repository</a>, without names.</>}</p>
      {share && <Share f={share} version={meta.data?.appVersion} onClose={() => setShare(null)} onHandled={share.handledAt === null ? () => { mark.mutate({ id: share.id, handled: true }); setShare(null) } : null} />}
    </Section>
  )
}

function Share({ f, version, onClose, onHandled }: { f: FeedbackNote; version: string | undefined; onClose: () => void; onHandled: (() => void) | null }) {
  const [opened, setOpened] = useState(false)
  if (opened) return (
    <Sheet title="Did you post it?" sub="The form is open in another tab. Nothing is public until you press Create there." onClose={onClose}>
      <div className="row">{onHandled && <button type="button" className="btn" onClick={onHandled}>Yes, mark it handled here</button>}<button type="button" className={`btn${onHandled ? ' quiet' : ''}`} onClick={onClose}>{onHandled ? 'Leave it open' : 'Close'}</button></div>
    </Sheet>
  )
  return (
    <Sheet title="Share it with every wing" sub="For a problem or an idea that isn’t just yours. The project’s issue list is public. Names and numbers are already out of this copy, but nicknames and first names can slip through. Read it before you go on." onClose={onClose}>
      <blockquote className="said"><b>{f.shared.title}</b>{'\n'}{f.shared.body}</blockquote>
      <div className="row"><a className="btn" href={publicForm(f, version)} target="_blank" rel="noreferrer" onClick={() => setOpened(true)}>Open the public form</a><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div>
      <p className="cap">You can change anything there. Nothing is posted until you press Create.</p>
    </Sheet>
  )
}

function Usage() {
  const q = useQuery<UsageResponse>({ queryKey: ['usage'], queryFn: () => apiFetch('/api/admin/usage') })
  if (!q.data) return null
  const d = q.data
  const nums: [string, number][] = [['People this week', d.distinctUsers7d], ['People this month', d.distinctUsers30d], ['Units looked at this week', d.unitsViewed7d], ['Pages and lookups this month', d.requests30d]]
  return <Section tone="tint" title="Who’s using it"><dl className="facts">{nums.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString()}</dd></div>)}</dl></Section>
}

/** Workspace account use by unit, when the IT team has loaded it. */
function Accounts() {
  const orgs = useOrgs()
  const id = orgs.data?.anchorOrgid
  const q = useQuery<AdoptionResponse>({ queryKey: ['adoption', id], enabled: id !== undefined, queryFn: () => apiFetch(`/api/orgs/${id}/adoption?descendants=1`) })
  if (!q.data?.units.length) return null
  return <Section title="Wing accounts" lead="How many members in each unit use their wing Google account."><div className="scroll"><table className="report"><thead><tr>{['Unit', 'Members', 'Accounts', 'Active', 'Signed in lately'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{q.data.units.map(u => <tr key={u.unit}><td data-l="Unit">{u.unit}</td><td data-l="Members">{u.rosterCount}</td><td data-l="Accounts">{u.totalAccounts}</td><td data-l="Active">{u.activeUsers}</td><td data-l="Signed in lately">{u.recentLogin}</td></tr>)}</tbody></table></div></Section>
}

function Log() {
  const q = useQuery<AuditResponse>({ queryKey: ['audit'], queryFn: () => apiFetch('/api/admin/audit') })
  const out = useMutation({ mutationFn: () => apiFetch('/api/admin/sessions/revoke-all', { method: 'POST' }), onSuccess: () => window.location.assign('/login') })
  const [sure, setSure] = useState(false)
  return (
    <Section title="Activity"><ul className="log cols">{q.data?.entries.slice(0, 24).map((e, i) => <li key={i}><b>{DID[e.action] ?? e.action.replace(/[._]/g, ' ')}</b> {when(e.at)}<span>{e.actorEmail}</span></li>)}</ul>
      <div className="row">{sure ? <><button type="button" className="btn danger" onClick={() => out.mutate()}>Yes, sign everyone out</button><button type="button" className="btn quiet" onClick={() => setSure(false)}>Keep everyone signed in</button></> : <button type="button" className="btn quiet" onClick={() => setSure(true)}>Sign everyone out</button>}</div></Section>
  )
}
