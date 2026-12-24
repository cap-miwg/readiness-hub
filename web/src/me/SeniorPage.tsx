import { ArrowRight, Award, Check, RefreshCw, Star } from 'lucide-react'
import type { MemberRecord, NextUp, SeniorPath } from '@shared/recordContracts'
import { gradeWords, Insignia } from '../art/Insignia'
import { Rack, Ribbon } from '../art/Ribbon'
import { day, monthYear, plural, span, unitName } from '../lib'
import { Masthead } from '../shell/Masthead'
import { EmergencyServices, Gauges, RecordDate, Section } from './shared'

export function SeniorPage({ r }: { r: MemberRecord }) {
  const s = r.senior
  const first = r.nextUp[0]
  return (
    <div className="page senior">
      <div className="coat">
        <Masthead />
        <div className="wrap uniform">
          <div className="u-copy">
            <div className="u-id">
              <Insignia grade={r.member.grade} />
              <div>
                <span className="plate">{r.member.last}</span>
                <p>{gradeWords(r.member.grade)} {r.member.first} {r.member.last}{r.member.unit && <span>{unitName(r.member.unit.name)}</span>}</p>
              </div>
            </div>
            <h1>{first ? first.title : 'You’re current across the board'}</h1>
            <p className="sub">{first ? first.detail : 'Nothing on your record needs attention.'}</p>
            <RecordDate asOf={r.asOf} brief />
          </div>
          {r.ribbons.length > 0 && (
            <div className="breast">
              <Rack ribbons={r.ribbons} />
              <svg className="pocket" viewBox="0 0 400 70" aria-hidden><path d="M4 4H396V34L200 62 4 34Z" /><path className="stitch" d="M10 10H390V31L200 57 10 31Z" /><circle cx="200" cy="40" r="7" /></svg>
              <p>{plural(r.ribbons.length, 'ribbon')} on record</p>
            </div>
          )}
        </div>
      </div>

      {r.nextUp.length > 1 && <section className="band first"><div className="wrap"><h2>After that</h2><ul className="ups">{r.nextUp.slice(1, 5).map(n => <Up key={n.title} n={n} />)}</ul></div></section>}

      <Section tone="tint" title="Keep it current"><Gauges items={r.currency} /></Section>

      {s?.promotion && <Promotion p={s.promotion} />}

      {s && <Section tone="tint" title="Education and training" lead={levelLead(s)}><Levels levels={s.levels} /></Section>}

      {s && (
        <Section title="Specialties and duties">
          <div className="two even">
            <div>
              <h3>Specialty tracks</h3>
              <ul className="tracks">{s.tracks.map(t => (
                <li key={t.name} className={t.rating.toLowerCase()}>
                  <strong>{t.name}</strong><Rating r={t.rating} />
                  <span>{t.rating === 'NONE' ? `Enrolled ${monthYear(t.since)}` : `${t.rating[0]}${t.rating.slice(1).toLowerCase()}, ${monthYear(t.since)}`}{t.rating === 'NONE' && !t.hasDuty && '. No matching duty yet'}</span>
                </li>))}
                {s.tracks.length === 0 && <li><span>Not enrolled in a specialty track yet. A Technician rating is part of Level 2.</span></li>}
              </ul>
            </div>
            <div>
              <h3>Duty positions</h3>
              <ul className="duties">{[...r.duties].sort((a, b) => Number(a.assistant) - Number(b.assistant)).map((d, i) => <li key={i}><strong>{d.title}{d.assistant && <em> assistant</em>}</strong><span>{d.unit}{d.since && `, since ${monthYear(d.since)}`}</span></li>)}
                {r.duties.length === 0 && <li><span>No duty position on record. Talk with your commander about where you’d like to help.</span></li>}
              </ul>
            </div>
          </div>
        </Section>
      )}

      <Section tone="tint" title="Emergency services"><EmergencyServices es={r.es} /></Section>
      <footer className="wrap foot"><RecordDate asOf={r.asOf} /></footer>
    </div>
  )
}

const TONE = { act: RefreshCw, ready: Award, build: ArrowRight } as const
function Up({ n }: { n: NextUp }) {
  const Icon = TONE[n.tone]
  return <li className={n.tone}><Icon size={26} aria-hidden /><div><strong>{n.title}</strong><span>{n.detail}</span></div></li>
}

function levelLead(s: SeniorPath): string {
  const w = s.levels.find(l => l.state === 'working' || l.state === 'pending')
  if (!w) return 'All five levels complete. That’s the whole program.'
  return w.state === 'pending' ? `${w.name} is in for approval.` : `You’re working on ${w.name}, which earns the ${w.award}.`
}

function Levels({ levels }: { levels: SeniorPath['levels'] }) {
  return (
    <ol className="levels">
      {levels.map(l => (
        <li key={l.id} className={l.state} aria-current={l.state === 'working' ? 'step' : undefined}>
          <div className="l-num">{l.id.slice(1)}{l.state === 'done' && <Check size={22} strokeWidth={3.5} aria-label="complete" />}</div>
          <strong>{l.award}</strong>
          {l.ribbon ? <Ribbon id={l.ribbon} label={`${l.award} ribbon`} faded={l.state !== 'done'} /> : <span className="cert">Certificate, no ribbon</span>}
          {l.state === 'done' ? <span>Earned {monthYear(l.completed)}</span>
            : l.state === 'pending' ? <span>Waiting for approval</span>
            : l.state === 'working' && l.tasksTotal === 0 ? <span>In progress</span>
            : l.state === 'working' ? <><div className="tasks" aria-hidden>{Array.from({ length: l.tasksTotal }, (_, i) => <i key={i} className={i < l.tasksDone ? 'on' : undefined} />)}</div><span>{l.tasksDone} of {l.tasksTotal} done</span></>
            : <span>Later</span>}
        </li>
      ))}
    </ol>
  )
}

function Promotion({ p }: { p: NonNullable<SeniorPath['promotion']> }) {
  const time = p.gates.find(g => g.key === 'time')
  const wait = p.earliest ? Math.round((new Date(p.earliest).getTime() - Date.now()) / 86_400_000) : null
  return (
    <section className="band">
      <div className="wrap grade">
        <div>
          <h2>{p.eligible ? `Ready for ${gradeWords(p.nextGrade)}` : `On the way to ${gradeWords(p.nextGrade)}`}</h2>
          <p className="lead">{p.eligible ? 'Every requirement on record is met. Your commander starts the promotion.' : time && !time.met && wait !== null ? `The earliest date is ${day(p.earliest, 'long')}, ${span(wait)} from now.` : 'You have the time in grade. Here’s what remains.'}</p>
          <ul className="gates">
            {p.gates.map(g => (
              <li key={g.key} className={g.met ? 'met' : undefined}>
                <div className="g-top"><strong>{g.label}</strong><span>{g.met && <Check size={19} strokeWidth={3} aria-hidden />}{g.detail}</span></div>
                {g.need !== null && g.have !== null && <div className="tank" aria-hidden><i style={{ width: `${Math.min(100, (g.have / g.need) * 100)}%` }} /></div>}
              </li>
            ))}
          </ul>
        </div>
        <Insignia grade={p.nextGrade} />
      </div>
    </section>
  )
}

function Rating({ r }: { r: 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER' }) {
  const n = { NONE: 0, TECHNICIAN: 1, SENIOR: 2, MASTER: 3 }[r]
  return <span className="rating" role="img" aria-label={r === 'NONE' ? 'No rating yet' : `${r.toLowerCase()} rating`}>{[1, 2, 3].map(i => <Star key={i} size={22} className={i <= n ? 'on' : undefined} aria-hidden />)}</span>
}
