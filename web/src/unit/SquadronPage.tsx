import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowUp } from 'lucide-react'
import type { ParticipationResponse } from '@shared/participationContracts'
import type { Board, BoardMember, BoardUnit } from '@shared/boardContracts'
import { apiFetch } from '../api/client'
import { Guidon } from '../art/Guidon'
import { Insignia } from '../art/Insignia'
import { count, monthYear, plural, unitName } from '../lib'
import { Section } from '../me/shared'
import { Clouds } from '../me/Climb'
import { Page } from '../shell/Page'
import { Notices } from '../shell/Notices'
import { cadetsOf, isReady, needsOf, oneAway, seniorsOf, unitInsight } from './insight'
import { byGrade, dueWords, Name, Names, NeedCard, shortName, Strength } from './parts'
import { UnitHead, WithBoard } from './UnitHead'

export function SquadronPage() {
  return <WithBoard>{(b, u) => {
    const say = unitInsight(b.members, unitName(b.org.name))
    const big = b.members.length > 70
    return (
      <Page kind="unit" asOf={b.asOf}>
        <div className="sky low">
          <svg className="backdrop" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice" aria-hidden><Clouds W={1440} H={520} /></svg>
          <div className="wrap hero withpic"><UnitHead u={u} board={b} title={say.title} sub={say.detail} /><Guidon label={b.org.label} /></div>
        </div>
        <Notices />
        <>
          {!big && <Formation members={b.members} />}
          {b.units.length > 0 && <Units b={b} />}
          <Next b={b} />
          <section className="band tint"><div className="wrap two even top">
            <div><h2>Strength</h2><Strength data={b.strength} /></div>
            <Attendance orgid={b.org.orgid} sub={b.sub} />
          </div></section>
          {b.safety && <Safety b={b} months={b.safety} />}
          <About b={b} />
        </>
      </Page>
    )
  }}</WithBoard>
}

/** Everyone in the squadron, fallen in by grade. */
function Formation({ members }: { members: readonly BoardMember[] }) {
  const groups = [['Seniors', seniorsOf(members)], ['Cadets', cadetsOf(members)]] as const
  return (
    <section className="band first" aria-labelledby="form-h"><div className="wrap">
      <h2 id="form-h">In formation</h2>
      <div className="formation">
        {groups.filter(([, l]) => l.length > 0).map(([name, list]) => (
          <div key={name} style={{ flexGrow: list.length }}>
            <h3>{plural(list.length, name.slice(0, -1).toLowerCase())}</h3>
            <ul>{[...list].sort(byGrade).map(m => {
              const go = (m.cadet && isReady(m as never)) || m.senior?.eligible
              const flag = go ? 'Ready to promote' : m.due.length ? 'Something to renew' : ''
              return <li key={m.capid}><Link to={`/m/${m.capid}`} title={[`${m.grade} ${m.first} ${m.last}`, flag].filter(Boolean).join(', ')}><Insignia grade={m.grade} />{go ? <i className="flag go" aria-label="Ready to promote"><ArrowUp size={16} strokeWidth={3.5} aria-hidden /></i> : m.due.length > 0 && <i className="flag" aria-label="Something to renew">!</i>}<span>{shortName(m)}</span></Link></li>
            })}</ul>
          </div>
        ))}
      </div>
      <p className="key"><i className="flag go" aria-hidden><ArrowUp size={16} strokeWidth={3.5} /></i> Ready to promote <i className="flag" aria-hidden>!</i> Something to renew</p>
    </div></section>
  )
}

function Next({ b }: { b: Board }) {
  const cadets = cadetsOf(b.members), seniors = seniorsOf(b.members)
  const needs = needsOf(cadets).slice(0, 3)
  const ready = cadets.filter(isReady), up = seniors.filter(s => s.senior.eligible)
  const due = b.members.filter(m => m.due.length > 0)
  const [all, setAll] = useState(false)
  return (
    <>
      {(needs.length > 0 || ready.length + up.length > 0) && (
        <Section title="What would help most" lead={cadets.length > 0 ? <>Ready now, then what the most cadets are waiting on. <Link to={`/unit/${b.org.orgid}/cadets`}>See everyone’s list</Link></> : undefined}>
          <ul className="needs">
            {ready.length + up.length > 0 && <li className="need go"><span className="badge" aria-hidden><ArrowUp size={28} strokeWidth={3} /></span><div><h3>Ready to promote<span>{plural(ready.length + up.length, 'member')}</span></h3><Names list={[...ready, ...up]} /></div></li>}
            {needs.map(n => <NeedCard key={n.offer} n={n} />)}
          </ul>
        </Section>
      )}
      {due.length > 0 && (
        <Section title="To renew" lead={`${plural(due.length, 'member')} with a membership, course or qualification that’s due.`}>
          <ul className="renew">{(all ? due : due.slice(0, 12)).map(m => <li key={m.capid}><Name m={m} /><span>{dueWords(m).map(d => <em key={d.text} className={d.bad ? 'bad' : undefined}>{d.text}</em>)}</span></li>)}</ul>
          {!all && due.length > 12 && <button type="button" className="btn quiet" onClick={() => setAll(true)}>Show all {due.length}</button>}
        </Section>
      )}
    </>
  )
}

function Attendance({ orgid, sub }: { orgid: number; sub: boolean }) {
  const q = useQuery<ParticipationResponse>({ queryKey: ['participation', orgid, sub], queryFn: () => apiFetch(`/api/orgs/${orgid}/participation?descendants=${sub}`) })
  if (!q.data) return <div><h2>Turnout</h2><p role="status">{q.isError ? 'Attendance didn’t load.' : 'Checking the sign-in log…'}</p></div>
  const months = q.data.monthly
  if (!q.data.recorded) return <div><h2>Turnout</h2><p className="empty">No meetings logged in eServices in the past year. Log attendance there and turnout shows up here.</p></div>
  const quiet = q.data.quietMembers
  return (
    <div>
      <h2>Turnout</h2>
      <div className="bars" role="img" aria-label={`Average attendance by month: ${months.filter(m => m.avgAttendanceRate !== null).map(m => `${monthYear(`${m.month}-01`)} ${Math.round(m.avgAttendanceRate! * 100)} percent`).join(', ')}`}>
        {months.map(m => { const p = m.avgAttendanceRate === null ? null : Math.round(m.avgAttendanceRate * 100); return <div key={m.month} title={p === null ? 'No meetings logged' : `${p}% at ${plural(m.meetings, 'meeting')}`}><b>{p === null ? '' : p}</b><i style={{ height: `${p ?? 0}%` }} /><span>{monthYear(`${m.month}-01`).slice(0, 3)}</span></div> })}
      </div>
      <p className="cap">Average percent present, by month</p>
      {quiet.count > 0 && <p className="quiet"><b>{count(quiet.count)} {quiet.count === 1 ? 'member hasn’t' : 'members haven’t'} been marked present in 60 days.</b> A call goes a long way.{quiet.members && <span className="names">{quiet.members.slice(0, 16).map(m => <Link key={m.capid} className="chip" to={`/m/${m.capid}`}>{m.fullName.replace(/^(\S+ )?(\S+), (.).*$/, '$2 $3.')}</Link>)}</span>}</p>}
    </div>
  )
}

const shareOf = (m: readonly BoardMember[]): number => Math.round((m.filter(x => x.safety === 'done' || x.safety === 'due').length / (m.length || 1)) * 100)
/** Monthly for every member, so it reads by the month and never as a list of who failed. */
function Safety({ b, months }: { b: Board; months: NonNullable<Board['safety']> }) {
  const left = b.members.filter(m => m.safety && m.safety !== 'done').sort((a, z) => a.last.localeCompare(z.last))
  const now = new Date().toLocaleDateString('en-US', { month: 'long' })
  const units = b.units.map(u => ({ u, m: b.members.filter(m => m.orgid === u.orgid && m.safety !== 'done') })).filter(x => x.m.length > 0).sort((a, z) => z.m.length - a.m.length).slice(0, 6)
  const pct = (m: (typeof months)[number]) => (m.of === 0 ? 0 : Math.round((m.done / m.of) * 100))
  return (
    <section className="band"><div className="wrap two even top">
      <div>
        <h2>Safety education</h2>
        <div className="bars" role="img" aria-label={`Members with safety education by month: ${months.map(m => `${monthYear(`${m.month}-01`)} ${pct(m)} percent`).join(', ')}`}>
          {months.map(m => <div key={m.month} title={`${m.done} of ${m.of}`}><b>{pct(m)}</b><i style={{ height: `${pct(m)}%` }} /><span>{monthYear(`${m.month}-01`).slice(0, 3)}</span></div>)}
        </div>
        <p className="cap">Percent of today’s members with a briefing or course on record, by month</p>
      </div>
      <div>
        <h3>{left.length === 0 ? `Everyone is done for ${now}` : `${plural(left.length, 'member')} still to go for ${now}`}</h3>
        <p>{left.length === 0 ? 'Every member’s is on record.' : 'Everyone needs it once a month. One briefing at a meeting covers everybody there, once it’s entered in eServices.'}</p>
        {b.units.length === 0 ? <Names list={left} max={18} /> : units.length > 0 && <ul className="log">{units.map(({ u, m }) => <li key={u.orgid}><Link to={`/unit/${u.orgid}`}>{unitName(u.name)}</Link><span>{m.length} of {u.seniors + u.cadets} still to go</span></li>)}</ul>}
      </div>
    </div></section>
  )
}

function About({ b }: { b: Board }) {
  const c = b.org.commander
  const years = b.org.command ? (b.org.type === 'WING' ? 3 : 4) : 4
  const ends = c?.since ? `${Number(c.since.slice(0, 4)) + years}${c.since.slice(4)}` : null
  return (
    <Section title={`About ${unitName(b.org.name)}`}>
      <dl className="about">
        {c && <div><dt>Commander</dt><dd><Link to={`/m/${c.capid}`}>{c.grade} {c.name}</Link>{c.since && <span>Since {monthYear(c.since)}. A {years}-year term would run to {monthYear(ends)}.</span>}</dd></div>}
        {(b.org.meets || b.org.city) && <div><dt>Meets</dt><dd>{b.org.meets ? [b.org.meets, b.org.city && `in ${b.org.city}`].filter(Boolean).join(', ') : b.org.city}</dd></div>}
        {b.nearby.length > 0 && <div><dt>Closest units</dt><dd className="near">{b.nearby.slice(0, 3).map(n => <span key={n.orgid}><Link to={`/unit/${n.orgid}`}>{unitName(n.name)}</Link>, {n.miles < 1 ? 'same place' : plural(n.miles, 'mile')}</span>)}</dd></div>}
        {b.org.parent && <div><dt>Part of</dt><dd><Link to={`/unit/${b.org.parent.orgid}`}>{unitName(b.org.parent.name)}</Link></dd></div>}
        {b.org.website && /^https?:\/\//i.test(b.org.website) && <div><dt>Website</dt><dd><a href={b.org.website} rel="noreferrer">{b.org.website.replace(/^https?:\/\/(www\.)?|\/$/g, '')}</a></dd></div>}
      </dl>
    </Section>
  )
}

type Col = 'name' | 'strength' | 'change' | 'ready' | 'away' | 'renew' | 'safety' | 'teams'
/** Squadrons side by side, for a group or the wing. */
function Units({ b }: { b: Board }) {
  const [sort, setSort] = useState<Col>('name')
  const rows = useMemo(() => {
    const by = new Map<number, BoardMember[]>()
    for (const m of b.members) { const l = by.get(m.orgid); if (l) l.push(m); else by.set(m.orgid, [m]) }
    return b.units.filter(u => u.seniors + u.cadets > 0).map(u => { const m = by.get(u.orgid) ?? [], c = cadetsOf(m); return { u, ready: c.filter(isReady).length + seniorsOf(m).filter(s => s.senior.eligible).length, away: c.filter(oneAway).length, renew: m.filter(x => x.due.length > 0).length, safety: shareOf(m) } })
  }, [b])
  const v = (r: (typeof rows)[number]): number => ({ name: 0, strength: r.u.seniors + r.u.cadets, change: r.u.change12 ?? -999, ready: r.ready, away: r.away, renew: r.renew, safety: r.safety, teams: r.u.ground + r.u.aircrew + r.u.suas })[sort]
  const list = [...rows].sort((a, z) => v(z) - v(a) || a.u.label.localeCompare(z.u.label))
  const head = (c: Col, text: string) => <th scope="col" aria-sort={sort === c ? (c === 'name' ? 'ascending' : 'descending') : undefined}><button type="button" onClick={() => setSort(c)}>{text}</button></th>
  const n = (x: number) => (x === 0 ? <span className="zero">0</span> : x)
  return (
    <section className="band first"><div className="wrap">
      <h2>{plural(rows.length, 'unit')}</h2>
      <p className="lead">Tap a heading to sort, or a unit to open it.</p>
      <div className="scroll"><table className="units">
        <thead><tr>{head('name', 'Unit')}{head('strength', 'Members')}{head('change', '12 months')}{head('ready', 'Ready to promote')}{head('away', 'One step away')}{head('renew', 'To renew')}{b.safety && head('safety', 'Safety current')}{head('teams', 'Mission teams')}</tr></thead>
        <tbody>{list.map(({ u, ...r }) => (
          <tr key={u.orgid}>
            <th scope="row"><Link to={`/unit/${u.orgid}`}>{unitName(u.name)}</Link><span>{[u.label, u.city, u.group && unitName(u.group), u.commander, u.meets?.split(',')[0]].filter(Boolean).join(', ')}</span></th>
            <td data-l="Members"><b>{u.seniors + u.cadets}</b><span>{u.seniors} sr, {u.cadets} cdt</span></td>
            <td data-l="12 months"><Change n={u.change12} /></td>
            <td data-l="Ready to promote">{n(r.ready)}</td><td data-l="One step away">{n(r.away)}</td><td data-l="To renew">{n(r.renew)}</td>{b.safety && <td data-l="Safety current">{r.safety}%</td>}
            <td data-l="Mission teams"><Teams u={u} /></td>
          </tr>))}</tbody>
      </table></div>
    </div></section>
  )
}
function Change({ n }: { n: number | null }) {
  return n === null ? <span className="zero">New</span> : <span className={n > 0 ? 'upc' : n < 0 ? 'downc' : 'zero'}>{n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'}</span>
}
function Teams({ u }: { u: BoardUnit }) {
  const t = [[u.ground, 'ground'], [u.aircrew, 'air'], [u.suas, 'sUAS']] as const
  const have = t.filter(([x]) => x > 0)
  return have.length ? <>{have.map(([x, w]) => `${x} ${w}`).join(', ')}</> : <span className="zero">None yet</span>
}
