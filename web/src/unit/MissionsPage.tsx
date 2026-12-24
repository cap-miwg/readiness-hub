import { Antenna, Binoculars, Camera, ClipboardList, Plane, Radio, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Board, BoardMember, NearbyUnit } from '@shared/boardContracts'
import { Aircraft } from '../art/Aircraft'
import { count, plural, unitName } from '../lib'
import { Section } from '../me/shared'
import { Page } from '../shell/Page'
import { byGrade, Names } from './parts'
import { UnitHead, WithBoard } from './UnitHead'

const QUALS: { group: string; codes: [code: string, name: string][] }[] = [
  { group: 'On the ground', codes: [['GTL', 'Ground Team Leader'], ['GTM1', 'Ground Team Member 1'], ['GTM2', 'Ground Team Member 2'], ['GTM3', 'Ground Team Member 3'], ['UDF', 'Urban Direction Finding']] },
  { group: 'In the air', codes: [['MP', 'Mission Pilot'], ['TMP', 'Transport Mission Pilot'], ['MO', 'Mission Observer'], ['MS', 'Mission Scanner'], ['AP', 'Airborne Photographer'], ['UASMP', 'sUAS Mission Pilot'], ['UAST', 'sUAS Technician']] },
  { group: 'At mission base', codes: [['IC3', 'Incident Commander 3'], ['IC2', 'Incident Commander 2'], ['IC1', 'Incident Commander 1'], ['OSC', 'Operations Section Chief'], ['PSC', 'Planning Section Chief'], ['LSC', 'Logistics Section Chief'], ['FASC', 'Finance/Admin Section Chief'], ['AOBD', 'Air Operations Branch Director'], ['GBD', 'Ground Branch Director'], ['CUL', 'Communications Unit Leader'], ['MRO', 'Mission Radio Operator'], ['MSA', 'Mission Staff Assistant'], ['FLM', 'Flight Line Marshaller'], ['FLS', 'Flight Line Supervisor']] },
]
const has = (m: BoardMember, code: string) => m.es.held.includes(code)

export function MissionsPage() {
  return <WithBoard>{(b, u) => <Missions b={b} u={u} />}</WithBoard>
}

function Missions({ b, u }: { b: Board; u: Parameters<typeof UnitHead>[0]['u'] }) {
  const teams: { name: string; Icon: LucideIcon; n: number; need: string; who: string[] }[] = [
    { name: 'Ground team', Icon: Binoculars, n: b.teams.ground, need: 'One leader and three team members', who: ['GTL', 'GTM1', 'GTM2', 'GTM3'] },
    { name: 'Direction finding team', Icon: Antenna, n: b.teams.udf, need: 'Two qualified members', who: ['UDF'] },
    { name: 'Aircrew', Icon: Plane, n: b.teams.aircrew, need: 'A mission pilot and a scanner or observer', who: ['MP', 'MO', 'MS'] },
    { name: 'sUAS team', Icon: Camera, n: b.teams.suas, need: 'A mission pilot and one more qualified person', who: ['UASMP', 'UAST'] },
  ]
  const go = teams.filter(x => x.n > 0)
  const list = go.map(x => (x.n > 1 ? `${count(x.n).toLowerCase()} ${x.name.replace('team', 'teams')}` : `${/^[aeiou]/i.test(x.name) ? 'an' : 'a'} ${x.name}`).replace(/\bA(ircrew)/, 'a$1').replace('Ground', 'ground').replace('Direction', 'direction'))
  const title = go.length === 0 ? 'No complete team yet. Here’s what’s missing' : `Could send ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]}`
  const close = teams.flatMap(x => x.who).filter((c, i, a) => a.indexOf(c) === i)
  const trainees = b.members.filter(m => m.es.training.length > 0).sort(byGrade)
  const noGes = b.members.filter(m => !has(m, 'GES'))
  return (
    <Page kind="unit" asOf={b.asOf}>
      <div className="night">
        <svg className="backdrop" viewBox="0 0 1440 560" preserveAspectRatio="xMaxYMax slice" aria-hidden>
          {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={(i * 397) % 1440} cy={(i * 173) % 380} r={i % 7 === 0 ? 1.9 : 1.1} fill="#fff" opacity={0.35 + (i % 5) * 0.12} />)}
          <path className="moon" d="M5.7-43.6A44 44 0 1 1-36.8 24.2 40 40 0 0 0 5.7-43.6Z" transform="translate(1330 205)" fill="#f4eed5" />
          <path d="M0 470 160 380 300 440 470 330 640 450 800 372 980 456 1130 360 1290 430 1440 350V560H0Z" fill="#081346" /><path d="M0 520 220 450 420 505 660 440 900 512 1130 452 1440 510V560H0Z" fill="#050c30" />
          <path d="M1085 292 905 560H1120Z" fill="#ffe9a3" opacity=".2" /><Aircraft x={1080} y={262} width={190} angle={-3} />
        </svg>
        <div className="wrap hero"><UnitHead u={u} board={b} title={title} sub="Counting each person once, with qualifications that are current today." /></div>
      </div>
      <>
        <section className="band first"><div className="wrap"><h2 className="vh">Teams</h2><ul className="teams">{teams.map(x => (
          <li key={x.name} className={x.n > 0 ? 'go' : undefined}><x.Icon size={38} aria-hidden /><b>{x.n}</b><div><h3>{x.name}{x.n !== 1 && 's'}</h3><p>{x.need}</p></div></li>))}</ul></div></section>
        <Section tone="tint" title="Who’s qualified" lead="Tap a name to open their page.">
          <div className="qgroups">{QUALS.map(g => {
            const rows = g.codes.map(([code, name]) => ({ code, name, who: b.members.filter(m => has(m, code)).sort(byGrade), train: b.members.filter(m => m.es.training.includes(code)).length })).filter(r => r.who.length > 0 || r.train > 0 || close.includes(r.code))
            return rows.length > 0 && <div key={g.group}><h3><Radio size={0} aria-hidden />{g.group}</h3><ul>{rows.map(r => <li key={r.code} className={r.who.length === 0 ? 'none' : undefined}><h4><b>{r.code}</b> {r.name}<span>{r.who.length}{r.train > 0 && `, ${r.train} in training`}</span></h4>{r.who.length > 0 && <Names list={r.who} max={8} />}{r.who.length === 1 && close.includes(r.code) && <p className="only">Only one person holds this.</p>}</li>)}</ul></div>
          })}</div>
        </Section>
        <Help b={b} />
        {trainees.length > 0 && <Section title="In training" lead={`${plural(trainees.length, 'member')} working toward a qualification. An evaluator and an afternoon can finish several.`}>
          <ul className="renew">{trainees.slice(0, 60).map(m => <li key={m.capid}><Names list={[m]} /><span>{m.es.training.join(', ')}</span></li>)}</ul>{trainees.length > 60 && <p className="cap">Showing the first 60. Choose a squadron to see its full list.</p>}
        </Section>}
        {noGes.length > 0 && noGes.length < b.members.length && <Section tone="tint" title="Where to start" lead={`${plural(noGes.length, 'member')} without General Emergency Services (GES), the first step for everyone.`}><Names list={noGes} max={24} /></Section>}
        <p className="wrap cap fine"><ClipboardList size={18} aria-hidden /> Team sizes: ground and direction finding from CAPR 60-3(I) 1-17; sUAS from CAPR 70-4 9.1.4. The aircrew minimum is a typical search crew, not a rule.</p>
      </>
    </Page>
  )
}

const TEAM: { key: 'ground' | 'udf' | 'aircrew' | 'suas'; name: string; one: string }[] = [
  { key: 'ground', name: 'Ground team', one: 'team' }, { key: 'udf', name: 'Direction finding team', one: 'team' }, { key: 'aircrew', name: 'Aircrew', one: 'crew' }, { key: 'suas', name: 'sUAS team', one: 'team' },
]
/** For what a unit can't field alone: the closest units that can, and who to call one step up. */
function Help({ b }: { b: Board }) {
  if (b.nearby.length === 0) return null
  const gaps = TEAM.filter(t => b.teams[t.key] === 0).map(t => ({ ...t, near: b.nearby.filter(n => n[t.key] > 0).slice(0, 3) })).filter(t => t.near.length > 0)
  if (gaps.length === 0 && b.esUpline.length === 0) return null
  const line = (n: NearbyUnit, t: (typeof TEAM)[number]) => <li key={n.orgid}><Link to={`/unit/${n.orgid}/missions`}>{unitName(n.name)}</Link><span>{[n.city, n.miles < 1 ? 'same place' : plural(n.miles, 'mile'), plural(n[t.key], t.one)].filter(Boolean).join(', ')}</span></li>
  return (
    <Section title={gaps.length > 0 ? 'Closest help' : 'Who to call'} lead={gaps.length > 0 ? 'The nearest units that can field what this one can’t. Miles are in a straight line.' : undefined}>
      {gaps.length > 0 && <div className="help-near">{gaps.map(t => <div key={t.key}><h3>{t.name}</h3><ul className="log">{t.near.map(n => line(n, t))}</ul></div>)}</div>}
      {b.esUpline.length > 0 && <p className="upline">Emergency services one step up: {b.esUpline.map((p, i) => <span key={p.capid}>{i > 0 && ', '}<Link to={`/m/${p.capid}`}>{p.grade} {p.name}</Link></span>)}, {unitName(b.esUpline[0]!.unit)}.</p>}
    </Section>
  )
}
