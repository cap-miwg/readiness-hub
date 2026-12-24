import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Board } from '@shared/boardContracts'
import { gradeWords, Insignia } from '../art/Insignia'
import { count, day, plural, unitName } from '../lib'
import { Section } from '../me/shared'
import { Page } from '../shell/Page'
import { oneLevelAway, seniorsOf, type SeniorRow } from './insight'
import { byGrade, dueWords, Name, Names, shortName } from './parts'
import { UnitHead, WithBoard } from './UnitHead'

const RANKED = { NONE: 0, TECHNICIAN: 1, SENIOR: 2, MASTER: 3 } as const
const RATING = { NONE: 'enrolled', TECHNICIAN: 'Technician', SENIOR: 'Senior', MASTER: 'Master' } as const
/** "Maj needs Level 3, Level 4 and time in grade until 9 Feb 2030" */
export function needs(s: SeniorRow['senior']): string {
  const parts = [...(s.missing.length > 0 ? s.missing : [s.open.includes('level') && 'the next level']), s.open.includes('duty') && 'selection for the position', s.open.includes('membership') && 'six months as a member', s.open.includes('time') && `time in grade until ${day(s.earliest)}`].filter((x): x is string => !!x)
  return `${s.nextGrade} needs ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? 'a closer look'}`
}

export function SeniorsPage() {
  return <WithBoard>{(b, u) => {
    const seniors = seniorsOf(b.members)
    const up = seniors.filter(s => s.senior.eligible), pending = seniors.filter(s => s.senior.pending)
    const oneOff = seniors.filter(s => !s.senior.eligible && s.senior.nextGrade && oneLevelAway(s))
    const newer = seniors.filter(s => s.senior.level < 2)
    const rated = seniors.flatMap(s => s.senior.tracks.filter(t => t.ready).map(t => ({ s, t })))
    const title = seniors.length === 0 ? 'No senior members in this unit' : up.length > 0 ? `${count(up.length)} senior ${up.length === 1 ? 'member meets' : 'members meet'} every promotion requirement` : pending.length > 0 ? `${count(pending.length)} ${pending.length === 1 ? 'level is' : 'levels are'} waiting for approval` : oneOff.length > 0 ? `${count(oneOff.length)} ${oneOff.length === 1 ? 'member is' : 'members are'} one level from promotion` : 'Where every senior member stands'
    return (
      <Page kind="unit" asOf={b.asOf}>
        <div className="coat">
          <div className="wrap hero wide"><UnitHead u={u} board={b} title={title} sub={`${plural(seniors.length, 'senior member')}, by the level they’ve completed.`} /></div>
          <Ladder seniors={seniors} />
        </div>
        {seniors.length > 0 && (
          <>
            {(up.length > 0 || pending.length > 0 || rated.length > 0 || oneOff.length > 0 || newer.length > 0) && (
              <Section title="Moves to make">
                <ul className="moves">
                  {up.length > 0 && <li><h3>Submit the promotion</h3><p>Every requirement on record is met.</p><Names list={up} /></li>}
                  {pending.length > 0 && <li><h3>Approve the level</h3><p>The member’s part is done.</p><Names list={pending} /></li>}
                  {rated.length > 0 && <Ratings list={rated} />}
                  {oneOff.length > 0 && <li><h3>Finish the level, then promote</h3><p>They already have the time in grade.</p><Names list={oneOff} /></li>}
                  {newer.length > 0 && <li><h3>Walk them through the start</h3><p>Still working on Level 1 or 2. A mentor makes the difference.</p><Names list={newer} /></li>}
                </ul>
              </Section>
            )}
            <Tracks seniors={seniors} />
            <Roster b={b} seniors={seniors} />
          </>
        )}
      </Page>
    )
  }}</WithBoard>
}

/** Exam passed and everything on record done, with no rating yet: a conversation away. */
function Ratings({ list }: { list: { s: SeniorRow; t: SeniorRow['senior']['tracks'][number] }[] }) {
  const [all, setAll] = useState(false)
  return (
    <li><h3>Ask about the rating</h3><p>They’ve passed the exam and finished everything eServices keeps for it. A mentor confirms the rest.</p>
      <ul className="rated">{(all ? list : list.slice(0, 8)).map(({ s, t }) => <li key={`${s.capid}${t.name}`}><Name m={s} /><span>{t.name}, {t.ready}</span></li>)}</ul>
      {!all && list.length > 8 && <button type="button" className="chip more" onClick={() => setAll(true)}>and {list.length - 8} more</button>}</li>
  )
}

function Ladder({ seniors }: { seniors: readonly SeniorRow[] }) {
  if (seniors.length === 0) return null
  const names = seniors.length <= 45
  const most = Math.max(...[0, 1, 2, 3, 4, 5].map(l => seniors.filter(s => s.senior.level === l).length))
  return (
    <div className="wrap"><ol className="steps">
      {[0, 1, 2, 3, 4, 5].map(l => {
        const here = seniors.filter(s => s.senior.level === l).sort(byGrade)
        return (
          <li key={l} style={{ ['--h' as string]: l }}>
            {names ? <ul>{here.map(m => <li key={m.capid}><Link to={`/m/${m.capid}`} className={m.senior.eligible ? 'go' : undefined}><Insignia grade={m.grade} />{shortName(m)}</Link></li>)}</ul>
              : <div className="heap" style={{ height: `${Math.max(4, (here.length / most) * 170)}px` }}><b>{here.length}</b></div>}
            <div className="riser"><b>{l === 0 ? 'Starting out' : `Level ${l}`}</b>{names && <span>{here.length || ''}</span>}</div>
          </li>
        )
      })}
    </ol></div>
  )
}

/** Who can do what: rated members by specialty. */
function Tracks({ seniors }: { seniors: readonly SeniorRow[] }) {
  const rows = useMemo(() => {
    const m = new Map<string, { s: SeniorRow; r: keyof typeof RANKED }[]>()
    for (const s of seniors) for (const t of s.senior.tracks) { const l = m.get(t.name) ?? []; l.push({ s, r: t.rating }); m.set(t.name, l) }
    return [...m].map(([name, l]) => ({ name, l: l.sort((a, b) => RANKED[b.r] - RANKED[a.r] || a.s.last.localeCompare(b.s.last)), rated: l.filter(x => x.r !== 'NONE').length })).sort((a, b) => b.rated - a.rated || a.name.localeCompare(b.name))
  }, [seniors])
  const [all, setAll] = useState(false)
  if (rows.length === 0) return null
  return (
    <Section tone="tint" title="Who knows what" lead="Specialty track ratings across the unit. Handy when you need a mentor or have a job to fill.">
      <ul className="who">{(all ? rows : rows.slice(0, 9)).map(r => (
        <li key={r.name}><details open={seniors.length <= 45}><summary><b>{r.name}</b><span>{r.rated} rated, {r.l.length - r.rated} enrolled</span></summary>
          <ul>{r.l.slice(0, 40).map(({ s, r: rating }) => <li key={s.capid}><Name m={s} /><em className={rating.toLowerCase()}>{RATING[rating]}</em></li>)}</ul></details></li>
      ))}</ul>
      {!all && rows.length > 9 && <button type="button" className="btn quiet" onClick={() => setAll(true)}>Show all {rows.length} specialties</button>}
    </Section>
  )
}

type View = 'all' | 'up' | 'renew' | '0' | '1' | '2' | '3' | '4' | '5'
function Roster({ b, seniors }: { b: Board; seniors: readonly SeniorRow[] }) {
  const [q, setQ] = useState(''), [view, setView] = useState<View>('all'), [max, setMax] = useState(40)
  const term = q.trim().toLowerCase()
  const list = seniors.filter(s => (!term || `${s.first} ${s.last} ${s.capid} ${s.duty ?? ''} ${s.senior.tracks.map(t => t.name).join(' ')}`.toLowerCase().includes(term)) && (view === 'all' || (view === 'up' ? s.senior.eligible : view === 'renew' ? s.due.length > 0 : s.senior.level === Number(view)))).sort(byGrade)
  const unit = new Map(b.units.map(u => [u.orgid, u.name]))
  return (
    <Section title="Everyone" id="everyone">
      <div className="filters">
        <label htmlFor="sq">Find<input id="sq" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name, CAP ID, duty or specialty" /></label>
        <label htmlFor="sv">Show<select id="sv" value={view} onChange={e => setView(e.target.value as View)}><option value="all">All seniors</option><option value="up">Meet promotion requirements</option><option value="renew">Something to renew</option>{[0, 1, 2, 3, 4, 5].map(l => <option key={l} value={String(l)}>{l === 0 ? 'Starting out' : `Completed Level ${l}`}</option>)}</select></label>
        <span role="status">{plural(list.length, 'member')}</span>
      </div>
      <ul className="roster">{list.slice(0, max).map(m => {
        const s = m.senior, due = dueWords(m)
        return <li key={m.capid}><Link to={`/m/${m.capid}`}>
          <Insignia grade={m.grade} />
          <span className="r-name"><b>{m.last}, {m.first}</b><span>{[m.grade, m.duty, b.units.length ? unitName(unit.get(m.orgid) ?? '') : null].filter(Boolean).join(', ')}</span></span>
          <span className="r-mid"><b>{s.level === 0 ? 'Starting out' : `Level ${s.level}`}</b><span className="mini five" role="img" aria-label={`Level ${s.level} of 5`}>{[1, 2, 3, 4, 5].map(i => <i key={i} className={i <= s.level ? 'on' : undefined} />)}</span></span>
          <span className={s.eligible ? 'r-say go' : 'r-say'}>{s.nextGrade === null ? 'No further promotion by time and level' : s.eligible ? `Ready for ${gradeWords(s.nextGrade)}` : needs(s)}{due[0] && <em className={due[0].bad ? 'bad' : undefined}>{due[0].text}{due.length > 1 && `, and ${due.length - 1} more`}</em>}</span>
        </Link></li>
      })}</ul>
      {list.length > max && <button type="button" className="btn quiet" onClick={() => setMax(9999)}>Show all {list.length}</button>}
      {list.length === 0 && <p className="empty">No one matches. Clear the search or show all seniors.</p>}
    </Section>
  )
}
