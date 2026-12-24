import { useState } from 'react'
import { Check, Plane } from 'lucide-react'
import type { CadetRequirement, CadetStep, MemberRecord } from '@shared/recordContracts'
import { gradeWords, Insignia } from '../art/Insignia'
import { Rack, Ribbon } from '../art/Ribbon'
import { count, day, monthYear, plural, unitName, useWidth } from '../lib'
import { Notices } from '../shell/Notices'
import { Page } from '../shell/Page'
import { ELEMENTS, reqWord } from '../words'
import { AchievementDetail } from './Details'
import { Climb } from './Climb'
import { SitDown, SitDownButton } from './SitDown'
import { EmergencyServices, Gauges, RecordDate, Section, turnoutWords, Who } from './shared'

/** What a leader signs off at the promotion review, as opposed to what the cadet goes and does. */
const AT_REVIEW = new Set(['leadershipExpectations', 'uniformWear', 'activeParticipation', 'cadetOath', 'leadershipFeedback'])

export function CadetPage({ r }: { r: MemberRecord }) {
  const path = r.cadet!
  const next = path.next
  const [ref, w] = useWidth<HTMLDivElement>()
  const small = w < 760
  const todo = next?.requirements.filter(q => !q.done && !AT_REVIEW.has(q.key)) ?? []
  const review = next?.requirements.filter(q => AT_REVIEW.has(q.key)) ?? []
  const finished = next?.requirements.filter(q => q.done && !AT_REVIEW.has(q.key)) ?? []
  const goal = next ? (next.newGrade ? gradeWords(next.grade) : next.name) : ''
  const me = r.member.self
  const [look, setLook] = useState<number | null>(null)
  const earned = path.steps.filter(s => s.state === 'done')

  return (
    <Page kind="cadet" asOf={r.asOf} after={<>{look !== null && <AchievementDetail capid={r.member.capid} id={look} onClose={() => setLook(null)} />}<SitDown r={r} /></>}>
      <div className="sky taller" ref={ref}>
        <div className="wrap hero">
          <div className="hero-copy">
            <Who r={r} />
            <h1>{headline(todo, next, goal, me ? null : r.member.first)}</h1>
            <p className="sub">{subline(todo, next)}</p>
            <RecordDate asOf={r.asOf} brief />
          </div>
        </div>
        <Climb path={path} width={w} height={small ? 270 : 660} />
        {next && !small && <NextCard next={next} />}
      </div>

      {me && <Notices />}
      {next && (
        <section className="band first">
          <div className="wrap">
            {small && <NextCard next={next} />}
            <div className="barhead"><p><b>{next.done} of {next.total}</b> done toward {next.name}{next.honors ? `, ${next.honors}` : ''}</p><SitDownButton self={me} /></div>
            <div className="reqbar" role="img" aria-label={`${next.done} of ${next.total} requirements complete`}>
              {next.requirements.map(q => <div key={q.key} className={`${q.element}${q.done ? ' on' : ''}`}><i>{q.done && <Check size={16} strokeWidth={3.5} />}</i><span>{reqWord(q.key).bar}</span></div>)}
            </div>
            <div className="two">
              <div>
                <h2>{todo.length ? (me ? 'Yours to finish' : 'Still to do') : me ? 'Your part is done' : 'Everything to do is done'}</h2>
                <ul className="reqs">{todo.map(q => <Req key={q.key} q={q} />)}</ul>
                {finished.length > 0 && <><h3>Finished</h3><ul className="reqs small">{finished.map(q => <Req key={q.key} q={q} />)}</ul></>}
              </div>
              <div className="review">
                <h2>{me ? 'At your promotion review' : 'Confirm at the review'}</h2>
                <p>{me ? 'Your leaders look for these when you go up for promotion. Come ready.' : 'Leaders check these before the promotion goes in.'}</p>
                <ul>{review.map(q => <li key={q.key} className={q.done ? 'on' : undefined}>{q.done ? <Check size={20} strokeWidth={3} aria-hidden /> : <span className="dot" aria-hidden />}<span>{q.label}{q.done && <em> Signed</em>}</span></li>)}</ul>
              </div>
            </div>
          </div>
        </section>
      )}

      <Section tone="tint" title="The whole climb" lead={`${me ? 'You’ve' : `${r.member.first} has`} earned ${earned.length} of 21 steps since ${monthYear(r.member.joined)}. Tap a step to see what it takes.`}>
        <div className="ladder">
          {([1, 2, 3, 4] as const).map(ph => {
            const steps = path.steps.filter(s => s.phase === ph)
            const got = steps.filter(s => s.state === 'done').length
            return (
              <details key={ph} open={!small || ph === path.phase} className={ph === path.phase ? 'now' : undefined}>
                <summary><b>Phase {['I', 'II', 'III', 'IV'][ph - 1]}</b> {['Learning', 'Leadership', 'Command', 'Executive'][ph - 1]}<span>{got} of {steps.length}</span></summary>
                <ol>{steps.map(s => <Step key={s.id} s={s} open={() => setLook(s.id)} />)}</ol>
              </details>
            )
          })}
        </div>
        <Milestone path={path} me={me} />
      </Section>

      <Section title="In the air">
        <Flights f={path.flights} me={me} />
      </Section>

      <Section tone="tint" title="Keep it current" lead={`${path.fitness.daysLeft !== null && path.fitness.daysLeft >= 0 ? `Fitness credit is good for ${plural(path.fitness.daysLeft, 'more day')}, through ${day(path.fitness.validUntil)}.` : 'Fitness credit lasts 180 days from reaching the Healthy Fitness Zone.'} ${turnoutWords(r)}`}>
        <Gauges items={[...(path.fitness.attained ? [{ key: 'hfz', label: 'Fitness credit', state: path.fitness.daysLeft! < 0 ? (r.asOf && path.fitness.validUntil! >= r.asOf ? 'check' as const : 'overdue' as const) : path.fitness.daysLeft! <= 60 ? 'soon' as const : 'good' as const, until: path.fitness.validUntil, daysLeft: path.fitness.daysLeft, windowDays: 180, note: null }] : []), ...r.currency]} />
      </Section>

      <Section title="Emergency services"><EmergencyServices r={r} /></Section>

      <section className="band blue">
        <div className="wrap rackband">
          <div>
            <h2>{me ? 'Your rack' : 'The rack'}</h2>
            <p className="lead">{plural(r.ribbons.length, 'ribbon')} on record in eServices, in the order they’re worn.</p>
            <ul className="acts">{path.activities.map((a, i) => <li key={i}><b>{a.name}</b><span>{[a.location, monthYear(a.completed)].filter(Boolean).join(', ')}</span></li>)}</ul>
          </div>
          <Rack ribbons={r.ribbons} />
        </div>
      </section>
    </Page>
  )
}

type Next = NonNullable<NonNullable<MemberRecord['cadet']>['next']>

function headline(todo: CadetRequirement[], next: Next | null, goal: string, other: string | null): string {
  if (other) {
    if (!next) return `${other} earned the Spaatz Award`
    if (todo.length === 0) return next.timeMet ? `${other} is ready to go up for ${goal}` : `${other} is done. ${goal} opens ${day(next.timeOn)}`
    return todo.length === 1 ? `${other} needs ${reqWord(todo[0]!.key).offer} to go up for ${goal}` : `${other} has ${count(todo.length).toLowerCase()} things left before ${goal}`
  }
  if (!next) return 'You earned the Spaatz Award'
  if (todo.length === 0) return next.timeMet ? `You’re ready to go up for ${goal}` : `Your work is done. ${goal} opens ${day(next.timeOn)}`
  if (todo.length === 1) return `${reqWord(todo[0]!.key).do} and go up for ${goal}`
  return `${count(todo.length)} things left before ${goal}`
}
function subline(todo: CadetRequirement[], next: Next | null): string {
  if (!next) return 'The highest award a cadet can earn.'
  const names = todo.map(t => reqWord(t.key).bar.toLowerCase())
  const list = names.length > 1 ? `Still to do: ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}. ` : ''
  const time = next.timeOn === null ? '' : next.timeMet ? 'Time in grade is already met.' : `Time in grade is met on ${day(next.timeOn, 'long')}.`
  return `${list}${time}`
}

function NextCard({ next }: { next: Next }) {
  return (
    <div className="nextcard">
      <Insignia grade={next.grade} />
      <div>
        <em>{next.newGrade ? 'Next grade' : 'Next step'}</em>
        <strong>{next.newGrade ? gradeWords(next.grade) : next.name}</strong>
        <span>{next.newGrade ? next.name : `Stays ${gradeWords(next.grade)}`}{next.honors && <>, honoring {next.honors}</>}</span>
        {next.ribbon && <Ribbon id={next.ribbon} label={`Ribbon for ${next.name}`} />}
      </div>
    </div>
  )
}

function Req({ q }: { q: CadetRequirement }) {
  const { Icon, name } = ELEMENTS[q.element]
  return (
    <li className={`${q.element}${q.done ? ' on' : ''}`}>
      <span className="badge" aria-hidden>{q.done ? <Check size={22} strokeWidth={3} /> : <Icon size={24} />}</span>
      <div><strong>{q.label}</strong><span>{q.note ?? name}</span></div>
    </li>
  )
}

function Step({ s, open }: { s: CadetStep; open: () => void }) {
  return (
    <li className={`${s.state}${s.milestone ? ' mile' : ''}`} aria-current={s.state === 'next' ? 'step' : undefined}>
      <Insignia grade={s.grade} />
      <div><strong><button type="button" onClick={open}>{s.honors ?? s.name}</button></strong><span>{s.honors ? `${s.name}, ` : ''}{s.grade}</span><em>{s.state === 'done' ? day(s.approved) || 'Earned' : s.state === 'next' ? 'Working on it' : ''}</em></div>
      {s.ribbon && <Ribbon id={s.ribbon} label={`${s.name} ribbon`} faded={s.state !== 'done'} />}
    </li>
  )
}

/** What each milestone opens up. Only benefits CAP states officially (CAPVA 60-100; gocivilairpatrol.com NCSA, IACE and scholarship pages). */
const OPENS: Record<number, string[]> = {
  10: ['Enlist in the Air Force as an Airman First Class (E-3)', 'Apply for CAP academic scholarships', 'Attend Cadet Officer School, from age 16', 'Start as a second lieutenant after moving to senior membership at 21'],
  14: ['Apply for the International Air Cadet Exchange, ages 18 to 20', 'Start as a first lieutenant after moving to senior membership at 21'],
  21: ['Start as a captain after moving to senior membership at 21'],
}
function Milestone({ path, me }: { path: NonNullable<MemberRecord['cadet']>; me: boolean }) {
  const at = path.next?.id
  const m = at === undefined ? undefined : path.steps.find(s => s.id >= at && OPENS[s.id])
  if (!m || at === undefined) return null
  const away = m.id - at + 1
  return (
    <div className="opens">
      <Insignia grade={m.grade} />
      <div><h3>{away === 1 ? `Next step: the ${m.name}` : `${count(away)} steps to the ${m.name}`}</h3><p>{me ? 'It lets you:' : 'It lets a cadet:'}</p><ul>{OPENS[m.id]!.map(o => <li key={o}>{o}</li>)}</ul></div>
    </div>
  )
}

function Flights({ f, me }: { f: NonNullable<MemberRecord['cadet']>['flights']; me: boolean }) {
  const p = f.powered.filter(x => x.flown).length, g = f.glider.filter(x => x.flown).length
  return (
    <>
      <p className="lead">
        {f.closed ? `Orientation flights end at 18. ${plural(p + g, 'front-seat flight')} logged.` : `${plural(p + g, 'front-seat flight')} flown. CAP funds five powered and five glider flights before ${me ? 'you turn' : 'a cadet turns'} 18.`}
        {f.backSeat > 0 && ` Plus ${plural(f.backSeat, 'back-seat ride')}.`}
      </p>
      <div className={f.closed ? 'flights closed' : 'flights'}>
        {([['Powered', f.powered], ['Glider', f.glider]] as const).filter(([, l]) => !f.closed || l.some(x => x.flown)).map(([name, list]) => (
          <div key={name}><h3>{name}</h3><ol>{list.filter(x => !f.closed || x.flown).map(x => <li key={x.syllabus} className={x.flown ? 'on' : undefined}><Plane size={26} aria-hidden /><b>{name === 'Powered' ? x.syllabus - 5 : x.syllabus}</b><span>{name === 'Powered' ? x.title : ''}</span><em>{x.flown ? day(x.flown) : f.closed ? '' : 'Open'}</em></li>)}</ol></div>
        ))}
      </div>
    </>
  )
}
