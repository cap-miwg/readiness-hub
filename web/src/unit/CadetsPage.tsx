import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Board } from '@shared/boardContracts'
import { Insignia } from '../art/Insignia'
import { count, day, plural, unitName, useWidth } from '../lib'
import { Clouds, course, Milestones, PhaseBar } from '../me/Climb'
import { Section } from '../me/shared'
import { Page } from '../shell/Page'
import { reqWord } from '../words'
import { cadetsOf, isReady, isWaiting, needsOf, oneAway, type CadetRow } from './insight'
import { byGrade, MiniBar, Names, NeedCard, shortName } from './parts'
import { UnitHead, WithBoard } from './UnitHead'

export function CadetsPage() {
  return <WithBoard>{(b, u) => {
    const cadets = cadetsOf(b.members)
    const ready = cadets.filter(isReady), away = cadets.filter(oneAway), waiting = cadets.filter(isWaiting)
    const needs = needsOf(cadets)
    return (
      <Page kind="unit" asOf={b.asOf}>
        <Sky cadets={cadets} head={
          <UnitHead u={u} board={b} title={cadets.length === 0 ? 'No cadets in this unit' : ready.length > 0 ? `${count(ready.length)} ${ready.length === 1 ? 'cadet is' : 'cadets are'} ready to go up` : away.length > 0 ? `${count(away.length)} ${away.length === 1 ? 'cadet is' : 'cadets are'} one step from promotion` : 'Pick a cadet and help them climb'}
            sub={cadets.length === 0 ? 'Choose another unit to see its cadets.' : `${plural(cadets.length, 'cadet')} on the climb.${ready.length > 0 && away.length > 0 ? ` ${count(away.length)} more ${away.length === 1 ? 'is' : 'are'} one step away.` : ''}`} />
        } />
        {cadets.length > 0 && (
          <>
            {ready.length > 0 && <Section title="Ready for a promotion review" lead="Their work is done and they have the time in grade. Leaders confirm the rest at the review."><Names list={ready} max={40} /></Section>}
            <Section tone={ready.length ? 'tint' : undefined} title="Who needs what" lead="Built for planning a meeting or sitting down with a cadet. The most useful things to offer come first.">
              <ul className="needs wide">{needs.map(n => <NeedCard key={n.offer} n={n} />)}</ul>
              {waiting.length > 0 && <div className="waiting"><h3>Done, and waiting on time in grade</h3><ul className="renew">{waiting.slice(0, 30).map(c => <li key={c.capid}><Names list={[c]} /><span><em>Opens {day(c.cadet.timeOn, 'long')}</em></span></li>)}</ul></div>}
            </Section>
            <Roster b={b} cadets={cadets} />
          </>
        )}
      </Page>
    )
  }}</WithBoard>
}

/** The unit's cadets at their places on the climb. */
function Sky({ cadets, head }: { cadets: readonly CadetRow[]; head: React.ReactNode }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const small = W < 760
  const H = small ? 270 : 640
  const { at, line } = course(W, H)
  const steps = useMemo(() => { const m = new Map<number, CadetRow[]>(); for (const c of cadets) { const l = m.get(c.cadet.step); if (l) l.push(c); else m.set(c.cadet.step, [c]) } return m }, [cadets])
  const names = !small && cadets.length <= 45
  const most = Math.max(1, ...[...steps.values()].map(l => l.length))
  return (
    <div className="sky tall" ref={ref}>
      <div className="wrap hero">{head}</div>
      <div className="crowd" style={{ height: H }}>
        <svg className="climb" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cadets by step: ${[...steps].sort((a, b) => a[0] - b[0]).map(([s, l]) => `${l.length} at step ${s}`).join(', ')}`}>
          <Clouds W={W} H={H} />
          <path d={line(0, 21)} fill="none" stroke="#fff" strokeWidth={small ? 2.5 : 3.5} strokeDasharray="2 9" strokeLinecap="round" />
          {Array.from({ length: 21 }, (_, i) => { const p = at(i + 1); return <circle key={i} cx={p.x} cy={p.y} r={small ? 3 : 4.5} fill="#1c4fae" stroke="#fff" strokeWidth="2" /> })}
          {!names && [...steps].map(([s, l]) => { const p = at(s); const r = (small ? 9 : 14) + (small ? 9 : 22) * Math.sqrt(l.length / most); return <g key={s}><circle cx={p.x} cy={p.y} r={r} fill="#fff" stroke="#001871" strokeWidth="2.5" /><text x={p.x} y={p.y + (small ? 5 : 7)} textAnchor="middle" className={small ? 'n sm' : 'n'}>{l.length}</text></g> })}
          <Milestones W={W} H={H} earned={0} below />
          <PhaseBar W={W} H={H} now={null} />
        </svg>
        {names && [...steps].map(([s, l]) => { const p = at(s)
          return <ul key={s} className="stack" style={{ left: p.x, bottom: H - p.y + 12 }}>{[...l].sort(byGrade).map(c => <li key={c.capid}><Link to={`/m/${c.capid}`} className={isReady(c) ? 'go' : undefined} aria-label={`${c.grade} ${c.first} ${c.last}`}>{c.first[0]}{c.last[0]}<span aria-hidden>{c.grade} {shortName(c)}</span></Link></li>)}</ul> })}
      </div>
    </div>
  )
}

type View = 'all' | 'ready' | 'away' | '1' | '2' | '3' | '4'
function Roster({ b, cadets }: { b: Board; cadets: readonly CadetRow[] }) {
  const [q, setQ] = useState(''), [view, setView] = useState<View>('all'), [max, setMax] = useState(40)
  const term = q.trim().toLowerCase()
  const list = cadets.filter(c => (!term || `${c.first} ${c.last} ${c.capid} ${c.duty ?? ''}`.toLowerCase().includes(term)) && (view === 'all' || (view === 'ready' ? isReady(c) : view === 'away' ? oneAway(c) : c.cadet.phase === Number(view) && c.cadet.step < 21))).sort(byGrade)
  const unit = new Map(b.units.map(u => [u.orgid, u.name]))
  return (
    <Section title="Everyone" id="everyone">
      <div className="filters">
        <label htmlFor="cq">Find<input id="cq" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name, CAP ID or duty" /></label>
        <label htmlFor="cv">Show<select id="cv" value={view} onChange={e => setView(e.target.value as View)}><option value="all">All cadets</option><option value="ready">Ready to promote</option><option value="away">One step away</option><option value="1">Phase I, Learning</option><option value="2">Phase II, Leadership</option><option value="3">Phase III, Command</option><option value="4">Phase IV, Executive</option></select></label>
        <span role="status">{plural(list.length, 'cadet')}</span>
      </div>
      <ul className="roster">{list.slice(0, max).map(m => {
        const c = m.cadet
        return <li key={m.capid}><Link to={`/m/${m.capid}`}>
          <Insignia grade={m.grade} />
          <span className="r-name"><b>{m.last}, {m.first}</b><span>{[m.grade, m.duty, b.units.length ? unitName(unit.get(m.orgid) ?? '') : null].filter(Boolean).join(', ')}</span></span>
          <span className="r-mid">{c.step === 21 ? <b>Spaatz Award earned</b> : <><b>{c.newGrade ? `To ${c.nextGrade}` : c.nextName}</b><MiniBar c={c} /></>}</span>
          <span className={isReady(m) ? 'r-say go' : 'r-say'}>{c.step === 21 ? 'The whole climb' : isReady(m) ? 'Ready for review' : c.todo.length === 0 ? `Opens ${day(c.timeOn)}` : `Needs ${c.todo.map(k => reqWord(k).bar.toLowerCase()).join(', ')}`}</span>
        </Link></li>
      })}</ul>
      {list.length > max && <button type="button" className="btn quiet" onClick={() => setMax(9999)}>Show all {list.length}</button>}
      {list.length === 0 && <p className="empty">No cadets match. Clear the search or show all cadets.</p>}
    </Section>
  )
}
