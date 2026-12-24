import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { OrgChartResponse } from '@shared/contracts'
import { apiFetch } from '../api/client'
import { Insignia } from '../art/Insignia'
import { plural, unitName } from '../lib'
import { Page } from '../shell/Page'
import { UnitHead, WithBoard } from './UnitHead'

type Node = NonNullable<OrgChartResponse['orgchart']>
const kids = (n: Node): Node[] => n.children as Node[]
const real = (n: Node) => n.type !== 'grouping' && !/^Additional Members|^Flight Member/i.test(n.title)
const walk = (n: Node): Node[] => [n, ...kids(n).flatMap(walk)]
/** "SMSgt Doe, Jane (A)" to its parts. */
const parse = (d: string) => { const m = /^(\S+(?: Lt| Col)?) (.+?), (.+?)( \(A\))?$/.exec(d); return m ? { grade: m[1]!.replace(/^(\d\w) Lt$/, '$1 Lt'), name: `${m[3]} ${m[2]}`, asst: !!m[4] } : { grade: '', name: d.replace(/ \(A\)$/, ''), asst: / \(A\)$/.test(d) } }

export function StaffPage() {
  const [open, setOpen] = useState(true)
  return <WithBoard>{(b, u) => (
    <Page kind="unit" asOf={b.asOf}>
      <Chart orgid={b.org.orgid}>{(chart, status) => {
        const posts = chart ? walk(chart).filter(real) : []
        const filled = posts.filter(p => p.members.length > 0).length
        return (
          <>
            <div className="coat"><div className="wrap hero wide">
              <UnitHead u={{ ...u, canSub: false }} board={b} title={chart ? `${filled} of ${posts.length} staff positions filled` : 'Staff'} sub={status ?? 'Who does what, and where there’s room to help.'}>
                {chart && <div className="row"><label className="switch"><input id="vac" type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} />Show open positions</label><button type="button" className="btn light noprint" onClick={() => window.print()}>Print or save as PDF</button></div>}
              </UnitHead></div></div>
            <div className="band first"><div className="wrap">{chart && <Tree root={chart} open={open} unit={unitName(b.org.name)} />}</div></div>
          </>
        )
      }}</Chart>
    </Page>
  )}</WithBoard>
}

function Chart({ orgid, children }: { orgid: number; children: (c: Node | null, status: string | null) => React.ReactNode }) {
  const q = useQuery<OrgChartResponse>({ queryKey: ['orgchart', orgid], queryFn: () => apiFetch(`/api/orgs/${orgid}/orgchart`) })
  return <>{children(q.data?.orgchart ?? null, q.isPending ? 'Building the chart…' : q.isError ? 'The staff chart didn’t load. Try again in a moment.' : q.data?.orgchart ? null : 'No staff positions on record for this unit.')}</>
}

function Tree({ root, open, unit }: { root: Node; open: boolean; unit: string }) {
  const branches = kids(root)
  // The cadet staff is its own chain; lift it out so it reads as one.
  const cadetTop = walk(root).find(n => n.type === 'cadet')
  const prune = (n: Node): Node => ({ ...n, children: kids(n).filter(c => c !== cadetTop).map(prune) }) as Node
  const cols = [...branches.map(prune).filter(n => n !== cadetTop), ...(cadetTop ? [cadetTop] : [])]
  return (
    <div className="chartpage">
      <h2 className="vh">Staff of {unit}</h2>
      <div className="cc"><Post n={root} big /></div>
      <div className="branches">{cols.map(c => (
        <section key={c.id} className={c.type === 'cadet' ? 'cadetstaff' : undefined}>
          <header>{c.type === 'grouping' ? <h3>{c.title}</h3> : <Post n={c} lead />}</header>
          <Posts list={kids(c)} open={open} />
        </section>
      ))}</div>
    </div>
  )
}
function Posts({ list, open }: { list: Node[]; open: boolean }) {
  const shown = list.filter(n => open || walk(n).some(x => x.members.length > 0))
  if (shown.length === 0) return null
  return <ul>{shown.map(n => <li key={n.id}><Post n={n} /><Posts list={kids(n)} open={open} /></li>)}</ul>
}
function Post({ n, big, lead }: { n: Node; big?: boolean; lead?: boolean }) {
  const crowd = !real(n)
  return (
    <div className={`post${n.members.length === 0 ? ' open' : ''}${big ? ' big' : ''}`}>
      {big || lead ? <h3>{n.title}</h3> : <h4>{n.title}</h4>}
      {n.members.length === 0 ? <span>Open</span> : crowd ? <details><summary>{plural(n.members.length, 'member')}</summary>{n.members.map((m, i) => <Person key={i} m={m} />)}</details> : n.members.map((m, i) => <Person key={i} m={m} />)}
    </div>
  )
}
function Person({ m }: { m: Node['members'][number] }) {
  const p = parse(m.display)
  const inner = <><Insignia grade={p.grade || 'SM'} /><span>{p.grade} {p.name}{p.asst && <em> assistant</em>}</span></>
  return m.capid === null ? <span className="person">{inner}</span> : <Link className="person" to={`/m/${m.capid}`}>{inner}</Link>
}
