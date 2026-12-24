import { useQuery } from '@tanstack/react-query'
import { Antenna, Binoculars, Camera, ClipboardList, Plane, Radio, type LucideIcon } from 'lucide-react'
import type { EsAnalysisResponse } from '@shared/contracts'
import type { Board, BoardMember } from '@shared/boardContracts'
import { apiFetch } from '../api/client'
import { Aircraft } from '../art/Aircraft'
import { count, plural } from '../lib'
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
  const q = useQuery<EsAnalysisResponse>({ queryKey: ['es', b.org.orgid, b.sub], queryFn: () => apiFetch(`/api/orgs/${b.org.orgid}/es?descendants=${b.sub}`) })
  const t = q.data?.es.teams
  const teams: { name: string; Icon: LucideIcon; n: number; need: string; who: string[] }[] = t ? [
    { name: 'Ground team', Icon: Binoculars, n: t.fieldOps.groundTeamsFieldable, need: 'One leader and three team members', who: ['GTL', 'GTM1', 'GTM2', 'GTM3'] },
    { name: 'Direction finding team', Icon: Antenna, n: t.fieldOps.udfTeamsFieldable, need: 'Two qualified members', who: ['UDF'] },
    { name: 'Aircrew', Icon: Plane, n: t.aircrew.teamsFieldable, need: 'A mission pilot and a scanner or observer', who: ['MP', 'MO', 'MS'] },
    { name: 'sUAS team', Icon: Camera, n: t.suas.teamsFieldable, need: 'A mission pilot and a technician', who: ['UASMP', 'UAST'] },
  ] : []
  const go = teams.filter(x => x.n > 0)
  const list = go.map(x => (x.n > 1 ? `${count(x.n).toLowerCase()} ${x.name.replace('team', 'teams')}` : `${/^[aeiou]/i.test(x.name) ? 'an' : 'a'} ${x.name}`).replace(/\bA(ircrew)/, 'a$1').replace('Ground', 'ground').replace('Direction', 'direction'))
  const title = !t ? 'Mission readiness' : go.length === 0 ? 'No complete team yet. Here’s who’s closest' : `Could send ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]}`
  const close = teams.flatMap(x => x.who).filter((c, i, a) => a.indexOf(c) === i)
  const trainees = b.members.filter(m => m.es.training.length > 0).sort(byGrade)
  const noGes = b.members.filter(m => !has(m, 'GES'))
  return (
    <Page kind="unit" asOf={b.asOf}>
      <div className="night">
        <svg className="backdrop" viewBox="0 0 1440 560" preserveAspectRatio="xMaxYMax slice" aria-hidden>
          {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={(i * 397) % 1440} cy={(i * 173) % 380} r={i % 7 === 0 ? 1.9 : 1.1} fill="#fff" opacity={0.35 + (i % 5) * 0.12} />)}
          <circle cx="1240" cy="120" r="44" fill="#f4eed5" /><circle cx="1224" cy="110" r="40" fill="#0a1a55" />
          <path d="M0 470 160 380 300 440 470 330 640 450 800 372 980 456 1130 360 1290 430 1440 350V560H0Z" fill="#081346" /><path d="M0 520 220 450 420 505 660 440 900 512 1130 452 1440 510V560H0Z" fill="#050c30" />
          <path d="M1085 292 905 560H1120Z" fill="#ffe9a3" opacity=".2" /><Aircraft x={1080} y={262} width={190} angle={-3} />
        </svg>
        <div className="wrap hero"><UnitHead u={u} board={b} title={title} sub={q.isError ? 'Team counts didn’t load. The lists below still work.' : 'Counting each person once, with current qualifications.'} /></div>
      </div>
      <>
        {t && <section className="band first"><div className="wrap"><h2 className="vh">Teams</h2><ul className="teams">{teams.map(x => (
          <li key={x.name} className={x.n > 0 ? 'go' : undefined}><x.Icon size={38} aria-hidden /><b>{x.n}</b><div><h3>{x.name}{x.n !== 1 && 's'}</h3><p>{x.need}</p></div></li>))}</ul></div></section>}
        <Section tone="tint" title="Who’s qualified" lead="Tap a name to open their page.">
          <div className="qgroups">{QUALS.map(g => {
            const rows = g.codes.map(([code, name]) => ({ code, name, who: b.members.filter(m => has(m, code)).sort(byGrade), train: b.members.filter(m => m.es.training.includes(code)).length })).filter(r => r.who.length > 0 || r.train > 0 || close.includes(r.code))
            return <div key={g.group}><h3><Radio size={0} aria-hidden />{g.group}</h3><ul>{rows.map(r => <li key={r.code} className={r.who.length === 0 ? 'none' : undefined}><h4><b>{r.code}</b> {r.name}<span>{r.who.length}{r.train > 0 && `, ${r.train} in training`}</span></h4>{r.who.length > 0 && <Names list={r.who} max={8} />}{r.who.length === 1 && close.includes(r.code) && <p className="only">Only one person holds this.</p>}</li>)}</ul></div>
          })}</div>
        </Section>
        {trainees.length > 0 && <Section title="In training" lead={`${plural(trainees.length, 'member')} working toward a qualification. An evaluator and an afternoon can finish several.`}>
          <ul className="renew">{trainees.slice(0, 60).map(m => <li key={m.capid}><Names list={[m]} /><span>{m.es.training.join(', ')}</span></li>)}</ul>{trainees.length > 60 && <p className="cap">Showing the first 60. Choose a squadron to see its full list.</p>}
        </Section>}
        {noGes.length > 0 && noGes.length < b.members.length && <Section tone="tint" title="Where to start" lead={`${plural(noGes.length, 'member')} without General Emergency Services (GES), the first step for everyone.`}><Names list={noGes} max={24} /></Section>}
        <p className="wrap cap fine"><ClipboardList size={18} aria-hidden /> Team sizes: ground and direction finding from CAPR 60-3(I) 1-17; sUAS from CAPR 70-4 9.1.4. The aircrew minimum is a typical search crew, not a rule.</p>
      </>
    </Page>
  )
}
