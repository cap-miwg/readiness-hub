import { useState } from 'react'
import { ArrowRight, Award, Check, RefreshCw, Star } from 'lucide-react'
import type { MemberRecord, NextUp, SeniorPath } from '@shared/recordContracts'
import { gradeWords, Insignia } from '../art/Insignia'
import { Rack, Ribbon } from '../art/Ribbon'
import { day, monthYear, plural, span } from '../lib'
import { Notices } from '../shell/Notices'
import { Page } from '../shell/Page'
import { LevelDetail, RUNG, TrackDetail, TrackPaper, type Track } from './Details'
import { RackNotes } from './RackNotes'
import { SitDown, SitDownButton } from './SitDown'
import { EmergencyServices, Gauges, RecordDate, Section, turnoutWords, UnitLink } from './shared'

export function SeniorPage({ r }: { r: MemberRecord }) {
  const s = r.senior
  const first = r.nextUp[0]
  const me = r.member.self
  const [look, setLook] = useState<string | null>(null)
  const [track, setTrack] = useState<Track | null>(null)
  return (
    <Page kind="senior" asOf={r.asOf} after={<>{look && <LevelDetail capid={r.member.capid} level={look} onClose={() => setLook(null)} />}{track && <TrackDetail t={track} onClose={() => setTrack(null)} />}{track?.next ? <TrackPaper t={track} name={`${r.member.grade} ${r.member.first} ${r.member.last}`} /> : <SitDown r={r} />}</>}>
      <div className="coat">
        <div className="wrap uniform">
          <div className="u-copy">
            <div className="u-id">
              <Insignia grade={r.member.grade} />
              <div>
                <span className="plate">{r.member.last}</span>
                <p>{gradeWords(r.member.grade)} {r.member.first} {r.member.last}<UnitLink r={r} /></p>
              </div>
            </div>
            <h1>{first ? first.title : me ? 'You’re current across the board' : `${r.member.first} is current across the board`}</h1>
            <p className="sub">{first ? first.detail : 'Nothing on record needs attention.'}</p>
            <RecordDate asOf={r.asOf} brief />
          </div>
          {r.rack.worn.length > 0 && (
            <div className="breast">
              <Rack ribbons={r.rack.worn} />
              <svg className="pocket" viewBox="0 0 400 70" aria-hidden><path d="M4 4H396V34L200 62 4 34Z" /><path className="stitch" d="M10 10H390V31L200 57 10 31Z" /><circle cx="200" cy="40" r="7" /></svg>
              <p><a href="#rack">{plural(r.rack.worn.length, 'ribbon')}, and why each is here</a></p>
            </div>
          )}
        </div>
      </div>

      {me && <Notices />}
      {(r.nextUp.length > 1 || !me) && <section className="band first"><div className="wrap"><div className="row between"><h2>{r.nextUp.length > 1 ? 'After that' : 'Sit down together'}</h2><SitDownButton self={me} /></div><ul className="ups">{r.nextUp.slice(1, 5).map(n => <Up key={n.title} n={n} />)}</ul></div></section>}

      <Section tone="tint" title="Keep it current" lead={turnoutWords(r) || undefined}><Gauges items={r.currency} /></Section>

      {s?.promotion && <Promotion p={s.promotion} />}

      {s && <Section tone="tint" title="Education and training" lead={levelLead(s, me)}><Levels levels={s.levels} open={setLook} /></Section>}

      {s && (
        <Section title="Specialties and duties" lead={s.tracks.some(t => t.next) ? 'Tap a specialty to see what its next rating takes.' : undefined}>
          <div className="two">
            <div>
              <h3>Specialty tracks</h3>
              <ul className="tracks">{s.tracks.map(t => <TrackRow key={t.name} t={t} open={() => setTrack(t)} />)}
                {s.tracks.length === 0 && <li><span>Not enrolled in a specialty track yet. A Technician rating is part of Level 2.</span></li>}
              </ul>
            </div>
            <div>
              <h3>Duty positions</h3>
              <ul className="duties">{[...r.duties].sort((a, b) => Number(a.assistant) - Number(b.assistant)).map((d, i) => <li key={i}><strong>{d.title}{d.assistant && <em> assistant</em>}</strong><span>{d.unit}{d.since && `, since ${monthYear(d.since)}`}</span></li>)}
                {r.duties.length === 0 && <li><span>No duty position on record. A good conversation to have with the commander.</span></li>}
              </ul>
            </div>
          </div>
        </Section>
      )}

      <Section tone="tint" title="Emergency services"><EmergencyServices r={r} /></Section>

      <Section id="rack" title={me ? 'Your ribbons' : 'The ribbons'} lead="In the order they’re worn, highest first."><RackNotes r={r} /></Section>
    </Page>
  )
}

const TONE = { act: RefreshCw, ready: Award, build: ArrowRight } as const
function Up({ n }: { n: NextUp }) {
  const Icon = TONE[n.tone]
  return <li className={n.tone}><Icon size={26} aria-hidden /><div><strong>{n.title}</strong><span>{n.detail}</span></div></li>
}

function levelLead(s: SeniorPath, me: boolean): string {
  const w = s.levels.find(l => l.state === 'working' || l.state === 'pending')
  if (!w) return 'All five levels complete. That’s the whole program.'
  return w.state === 'pending' ? `${w.name} is in for approval.` : `${me ? 'You’re working' : 'Working'} on ${w.name}, which earns the ${w.award}. Tap a level to see its tasks.`
}

function Levels({ levels, open }: { levels: SeniorPath['levels']; open: (id: string) => void }) {
  return (
    <ol className="levels">
      {levels.map(l => (
        <li key={l.id} className={l.state} aria-current={l.state === 'working' ? 'step' : undefined}>
          <div className="l-num">{l.id.slice(1)}{l.state === 'done' && <Check size={22} strokeWidth={3.5} aria-label="complete" />}</div>
          <strong><button type="button" onClick={() => open(l.id)}><span className="vh">{l.name}, </span>{l.award}</button></strong>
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
          <p className="lead">{p.eligible ? 'Every requirement on record is met. The commander starts the promotion.' : time && !time.met && wait !== null ? `The earliest date is ${day(p.earliest, 'long')}, ${span(wait)} from now.` : 'Time in grade is met. Here’s what remains.'}</p>
          <ul className="gates">
            {p.gates.map(g => (
              <li key={g.key} className={g.met ? 'met' : undefined}>
                <div className="g-top"><strong>{g.label}</strong><span>{g.met && <Check size={19} strokeWidth={3} aria-hidden />}{g.detail}</span></div>
                {g.need !== null && g.have !== null && <div className="tank" aria-hidden><i style={{ width: `${Math.min(100, (g.have / g.need) * 100)}%` }} /></div>}
              </li>
            ))}
          </ul>
          {p.notes.length > 0 && <p className="cap gate-notes">{p.notes.join(' ')}</p>}
        </div>
        <Insignia grade={p.nextGrade} />
      </div>
    </section>
  )
}

/** Stars for the ratings held, ticks for the next one, and the next thing the record is missing. */
function TrackRow({ t, open }: { t: Track; open: () => void }) {
  const n = t.next
  const done = n?.checks.filter(c => c.done).length ?? 0
  const left = n?.checks.find(c => !c.done && c.kind !== 'months') ?? n?.checks.find(c => !c.done)
  const held = `${t.rating === 'NONE' ? 'Enrolled' : RUNG[t.rating]}${t.since ? `${t.rating === 'NONE' ? '' : ' since'} ${monthYear(t.since)}` : ''}`
  return (
    <li className={n?.ready ? 'full' : undefined}>
      <button type="button" onClick={open}>
        <span className="t-top"><strong>{t.name}</strong><Rating r={t.rating} /></span>
        <span className="t-held">{held}{t.rating === 'NONE' && !t.hasDuty && '. No matching duty yet'}</span>
        {n && n.checks.length > 0 && <span className="t-next"><span className="tasks" aria-hidden>{n.checks.map((c, i) => <i key={i} className={c.done ? 'on' : undefined} />)}</span><span>{n.ready ? `Ready to ask for ${RUNG[n.to]}` : `${done} of ${n.checks.length} toward ${RUNG[n.to]}`}</span></span>}
        {n && !n.ready && left && <span className="t-left">Next: {left.text}</span>}
      </button>
    </li>
  )
}

function Rating({ r }: { r: 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER' }) {
  const n = { NONE: 0, TECHNICIAN: 1, SENIOR: 2, MASTER: 3 }[r]
  return <span className="rating" role="img" aria-label={r === 'NONE' ? 'No rating yet' : `${r.toLowerCase()} rating`}>{[1, 2, 3].map(i => <Star key={i} size={22} className={i <= n ? 'on' : undefined} aria-hidden />)}</span>
}
