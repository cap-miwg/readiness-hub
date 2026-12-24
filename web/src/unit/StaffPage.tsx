import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import type { StaffOffice, StaffPerson, StaffPost, StaffResponse, StaffSection, StaffUnit } from '@shared/staffContracts'
import { apiFetch } from '../api/client'
import { Insignia } from '../art/Insignia'
import { plural, unitName } from '../lib'
import { Page } from '../shell/Page'
import { UnitHead, WithBoard } from './UnitHead'

export function StaffPage() {
  return <WithBoard>{(b, u) => <Staff key={b.org.orgid} b={b} u={u} />}</WithBoard>
}

function Staff({ b, u }: { b: Parameters<typeof UnitHead>[0]['board']; u: Parameters<typeof UnitHead>[0]['u'] }) {
  const id = b.org.orgid
  const q = useQuery<StaffResponse>({ queryKey: ['staff', id], queryFn: () => apiFetch(`/api/orgs/${id}/staff`) })
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const [vacant, setVacant] = useState(false)
  const s = q.data
  const keys = s ? [...s.sections.flatMap(x => [...x.leads.filter(p => p.people.length > 1).map(p => p.title), ...x.offices.filter(o => folded(o, vacant).count > 0).map(o => o.key)]), ...s.units.filter(x => x.units.length > 0).map(x => String(x.orgid)), ...(s.free.length > 0 ? ['free'] : [])] : []
  const every = keys.length > 0 && keys.every(k => opened.has(k))
  const fold: Fold = { opened, vacant, flip: k => setOpened(o => { const n = new Set(o); if (!n.delete(k)) n.add(k); return n }) }
  const title = !s ? 'Staff' : s.counts.people === 0 ? 'No staff positions on record' : `${plural(s.counts.people, 'person', 'people')} on staff${s.counts.jobs > s.counts.people ? `, holding ${s.counts.jobs} jobs` : ''}`
  return (
    <Page kind="unit" asOf={b.asOf}>
      <div className="coat"><div className="wrap hero wide">
        <UnitHead u={{ ...u, canSub: false }} board={b} title={title} sub={q.isPending ? 'Building the chart…' : q.isError ? 'The staff chart didn’t load. Try again in a moment.' : 'Who runs each office. Open one to see everybody in it.'}>
          {s && <div className="row noprint">
            {keys.length > 0 && <button type="button" className="btn light" onClick={() => setOpened(every ? new Set() : new Set(keys))}>{every ? 'Close everything' : 'Open everything'}</button>}
            <button type="button" className="btn light" onClick={() => window.print()}>Print or save as PDF</button>
            {s.counts.open > 0 && <label className="switch"><input id="vac" type="checkbox" checked={vacant} onChange={e => setVacant(e.target.checked)} />Show {plural(s.counts.open, 'open position')}</label>}
          </div>}
        </UnitHead></div></div>
      {s ? (
        <div className="band first"><div className="wrap staff">
          <h2 className="vh">Staff of {unitName(b.org.name)}</h2>
          <div className="command">
            <Leader post={s.commander} big />
            {s.command.filter(p => vacant || p.people.length > 0).map(p => <Leader key={p.title} post={p} />)}
          </div>
          {s.sections.map(x => <Block key={x.key} s={x} fold={fold} />)}
          {s.units.length > 0 && <Units units={s.units} fold={fold} />}
          {s.free.length > 0 && <section className="block noprint"><header><h2>Room to help</h2></header><Card id="free" name={`${plural(s.free.length, 'senior member')} with no staff job`} count={s.free.length} more="See who" fold={fold} front={<p>Someone to ask when a position opens.</p>}><People list={s.free} /></Card></section>}
          {s.unlisted > 0 && <p className="cap">{plural(s.unlisted, 'more position is', 'more positions are')} held by someone who isn’t in our member file, usually a member of another wing.</p>}
        </div></div>
      ) : <div className="band first" />}
    </Page>
  )
}

interface Fold { opened: ReadonlySet<string>; vacant: boolean; flip: (key: string) => void }

/** Splits an office into what its card always shows and what stays folded. */
function folded(o: StaffOffice, vacant: boolean) {
  const posts = o.posts.filter(p => vacant || p.people.length > 0)
  // An office can be staffed below its lead: show the first person who is there.
  const lead = o.lead.people.length > 0 || (o.lead.open && vacant) ? o.lead : posts[0] ?? o.lead
  const chiefs = lead.people.filter(p => !p.asst)
  const front = chiefs.length > 0 ? chiefs : lead.open && vacant ? [] : lead.people.slice(0, 1)
  const rest = lead.people.filter(p => !front.includes(p))
  const under = posts.filter(p => p !== lead)
  return { lead, front, rest, under, count: rest.length + under.reduce((n, p) => n + Math.max(p.people.length, 1), 0) }
}

function Block({ s, fold }: { s: StaffSection; fold: Fold }) {
  const offices = s.offices.filter(o => fold.vacant || o.lead.people.length > 0 || o.posts.some(p => p.people.length > 0))
  const leads = s.leads.filter(p => fold.vacant || p.people.length > 0)
  if (offices.length === 0 && leads.length === 0) return null
  return (
    <section className={s.key === 'cadets' ? 'block cadets' : 'block'}>
      <header>
        <h2>{s.name}</h2>
        {leads.map(p => {
          const chiefs = p.people.filter(x => !x.asst), rest = p.people.filter(x => x.asst)
          const shown = chiefs.length > 0 ? chiefs : rest.slice(0, 1), more = rest.filter(x => !shown.includes(x))
          const open = fold.opened.has(p.title)
          return (
            <div key={p.title} className="head">
              <div><span>{p.title}</span>{shown.length === 0 && <b className="none">Open</b>}<People list={shown} /></div>
              {more.length > 0 && <><button type="button" className="fold noprint" aria-expanded={open} onClick={() => fold.flip(p.title)}>{plural(more.length, 'assistant')}<ChevronDown size={20} aria-hidden /></button><div className="folded" hidden={!open}><People list={more} plain /></div></>}
            </div>
          )
        })}
      </header>
      <div className="offices">{offices.map(o => <Office key={o.key} o={o} fold={fold} />)}</div>
    </section>
  )
}

function Office({ o, fold }: { o: StaffOffice; fold: Fold }) {
  const { lead, front, rest, under, count } = folded(o, fold.vacant)
  // The title says something new only when it isn't "Director of Safety" under Safety.
  const words = lead.title.toLowerCase().includes(o.name.toLowerCase().slice(0, 8)) || (o.key === 'it' && / IT$/.test(lead.title)) ? null : lead.title
  return (
    <Card id={o.key} name={o.name} count={count} fold={fold} front={front.length > 0 ? <>{words && <span className="job">{words}</span>}<People list={front} /></> : <b className="none">{o.lead.open ? 'Open' : 'No lead on record'}</b>}>
      {rest.length > 0 && <><h4>{rest.length > 1 ? 'Assistants' : 'Assistant'}</h4><People list={rest} plain /></>}
      {under.map(p => <div key={p.title}><h4>{p.title}</h4>{p.open && p.people.length === 0 ? <b className="none">Open</b> : <People list={p.people} />}</div>)}
    </Card>
  )
}

function Card({ id, name, count, more = `${count} more`, front, fold, children }: { id: string; name: string; count: number; more?: string; front: React.ReactNode; fold: Fold; children: React.ReactNode }) {
  const open = fold.opened.has(id)
  return (
    <section className={open ? 'office open' : 'office'}>
      <h3>{count > 0
        ? <button type="button" className="fold" aria-expanded={open} onClick={() => fold.flip(id)}><span>{name}</span><em>{open ? 'Close' : more}</em><ChevronDown size={22} aria-hidden /></button>
        : name}</h3>
      {front}
      {count > 0 && <div className="folded" hidden={!open}>{children}</div>}
    </section>
  )
}

function Units({ units, fold }: { units: StaffUnit[]; fold: Fold }) {
  const groups = units.some(x => x.units.length > 0)
  const boss = (x: StaffUnit) => x.commander.length > 0 ? <People list={x.commander} /> : <b className="none">No commander on record</b>
  const link = (x: StaffUnit) => <Link to={`/unit/${x.orgid}/staff`}>{unitName(x.name)}</Link>
  return (
    <section className="block">
      <header><h2>{groups ? 'Groups and squadrons' : 'Squadrons'}</h2></header>
      <div className="offices">{units.map(x => {
        const open = fold.opened.has(String(x.orgid))
        return (
          <section key={x.orgid} className={open ? 'office open' : 'office'}>
            <h3>{link(x)}</h3>{boss(x)}
            {x.units.length > 0 && <><button type="button" className="fold low" aria-expanded={open} onClick={() => fold.flip(String(x.orgid))}>{plural(x.units.length, 'unit')}<ChevronDown size={20} aria-hidden /></button>
              <div className="folded" hidden={!open}>{x.units.map(y => <div key={y.orgid}><h4>{link(y)}</h4>{boss(y)}</div>)}</div></>}
          </section>
        )
      })}</div>
    </section>
  )
}

function Leader({ post, big }: { post: StaffPost; big?: boolean }) {
  return <section className={big ? 'leader boss' : 'leader'}><h3>{post.title}</h3>{post.people.length === 0 ? <b className="none">{big ? 'No commander on record' : 'Open'}</b> : <People list={post.people} />}</section>
}

function People({ list, plain }: { list: StaffPerson[]; plain?: boolean }) {
  return <>{list.map(p => <Link key={p.capid} className="person" to={`/m/${p.capid}`}><Insignia grade={p.grade || 'SM'} /><span>{p.grade} {p.name}{p.asst && !plain && <em>, assistant</em>}</span></Link>)}</>
}
