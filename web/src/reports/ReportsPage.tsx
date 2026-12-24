import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, FileText } from 'lucide-react'
import type { ReportMeta, ReportResult, ReportsListResponse } from '@shared/reportContracts'
import { apiFetch, ApiError } from '../api/client'
import { plural, unitName } from '../lib'
import { Page } from '../shell/Page'
import { flatten, useOrgs, useUnitId } from '../unit/useBoard'
import { exportReportCsv } from './exportCsv'
import { exportReportPdf } from './exportPdf'
import { formatCell, notesOf } from './format'

const GROUPS: [string, string[]][] = [
  ['Promotions and progress', ['promotion', 'near-promotion', 'approval', 'track-ratings', 'cadet-no-promotion', 'promotion-requirements', 'recent-promotions']],
  ['Training and currency', ['safety-education', 'cadet-protection', 'tlc-compliance', 'training', 'discrepancies', 'membership-lapse']],
  ['Cadet programs', ['aerospace-education', 'encampment-status', 'oflight-status', 'approaching-age-milestone', 'cac-representatives']],
  ['Awards and command', ['qcua', 'qua', 'commander-terms']],
  ['Membership and resources', ['recruiting-trends', 'retention-analysis', 'participation-summary', 'quiet-members', 'logistics-property']],
]
/** Our words for each report; the server's titles stay as the fallback for anything new. */
const SAY: Record<string, [title: string, description: string]> = {
  promotion: ['Seniors ready to promote', 'Every requirement on record is met: time, level and position.'],
  'near-promotion': ['Seniors close to promotion', 'Within six months on time in grade, or a few tasks from the level they need.'],
  approval: ['Levels waiting on someone', 'Work that’s finished but still needs to be submitted or approved.'],
  'track-ratings': ['Specialty ratings within reach', 'Passed the exam, no rating yet. Many only need someone to ask.'],
  'cadet-no-promotion': ['Cadets due for a check-in', 'No promotion in the past 120 days. A conversation usually finds out why.'],
  'promotion-requirements': ['Every cadet, every requirement', 'What each cadet has done and has left for the next step.'],
  'recent-promotions': ['Recent cadet promotions', 'Promoted in the past 30 or 60 days. Good for a shout-out.'],
  'safety-education': ['Safety education this month', 'Who’s done, and who still needs it. Bring it to the next meeting.'],
  'cadet-protection': ['Cadet Protection training', 'Who’s overdue or due soon on the yearly refresher.'],
  'tlc-compliance': ['Training Leaders of Cadets', 'Who holds current TLC credit, and which units have the two they need.'],
  training: ['Classes to offer next', 'The instructor-led modules the most members still need.'],
  discrepancies: ['Duties without a matching specialty', 'Members in a job who aren’t enrolled in the track that goes with it.'],
  'membership-lapse': ['Memberships running out', 'Everyone whose membership ends in the next 90 days.'],
  'aerospace-education': ['Aerospace modules', 'Which Aerospace Dimensions modules each cadet has finished, and how.'],
  'encampment-status': ['Encampment', 'Who’s been, and who still needs it for the Mitchell Award.'],
  'oflight-status': ['Orientation flights', 'Flights each cadet has flown and has left before 18.'],
  'approaching-age-milestone': ['Turning 18 or 21', 'Cadets with a Cadet Protection course or a membership change coming.'],
  'cac-representatives': ['Cadet Advisory Council', 'Representatives and assistants, by unit.'],
  qcua: ['Quality Cadet Unit Award', 'How the unit measures up on each criterion.'],
  qua: ['Quality Unit Award', 'The region’s criteria, one by one.'],
  'commander-terms': ['Commander terms', 'When each commander took over and when a standard term would end.'],
  'recruiting-trends': ['Recruiting', 'New members by month and how the pace compares.'],
  'retention-analysis': ['Renewals', 'Who stays, by month and by member type.'],
  'participation-summary': ['Meeting attendance', 'Turnout by unit from the eServices sign-in log.'],
  'quiet-members': ['Members we haven’t seen', 'Nobody has marked them present in 60 days.'],
  'logistics-property': ['Vehicles and equipment', 'What the unit is signed for, and what’s down.'],
}
/** Replaced by the live lists on the squadron page. */
const RETIRED = new Set(['finding-acks'])

export function ReportsPage() {
  const { id } = useParams()
  const list = useQuery<ReportsListResponse, ApiError>({ queryKey: ['reports'], queryFn: () => apiFetch('/api/reports'), staleTime: Infinity })
  const orgs = useOrgs()
  const units = orgs.data ? flatten(orgs.data.tree) : []
  const [params, setParams] = useSearchParams()
  const mine = useUnitId()
  const unit = Number(params.get('unit') ?? mine ?? 0)
  const node = units.find(u => u.orgid === unit)
  const sub = (node?.children.length ?? 0) > 0 && params.get('only') !== '1'
  const pick = (k: string, v: string | null) => setParams(p => { const n = new URLSearchParams(p); if (v === null) n.delete(k); else n.set(k, v); return n }, { replace: true })
  const reports = (list.data?.reports ?? []).filter(r => !RETIRED.has(r.id)).map(r => (SAY[r.id] ? { ...r, title: SAY[r.id]![0], description: SAY[r.id]![1] } : r))
  const report = reports.find(r => r.id === id)
  const scope = (
    <div className="filters light">
      <label htmlFor="ru">For<select id="ru" value={unit} onChange={e => pick('unit', e.target.value)}>{units.map(u => <option key={u.orgid} value={u.orgid}>{u.unit.padStart(3, '0')} {unitName(u.name)}</option>)}</select></label>
      {(node?.children.length ?? 0) > 0 && <label className="switch"><input id="rs" type="checkbox" checked={sub} onChange={e => pick('only', e.target.checked ? null : '1')} />Include units below</label>}
    </div>
  )
  return (
    <Page asOf={null}>
      <div className="coat short"><div className="wrap hero wide"><div className="hero-copy">
        {report && <Link className="back" to={`/reports?${params}`}><ArrowLeft size={20} aria-hidden /> All reports</Link>}
        <h1>{report?.title ?? 'Reports'}</h1>
        <p className="sub">{report?.description ?? 'Lists to print, share or open in a spreadsheet. For day-to-day work, start with the Squadron page.'}</p>
        {scope}
      </div></div></div>
      <div className="band first"><div className="wrap">
        {list.isError && <p role="alert">{list.error.message}</p>}
        {id && report && unit > 0 && <Report key={`${id}${unit}${sub}`} r={report} unit={unit} sub={sub} />}
        {id && list.isSuccess && !report && <p className="empty">That report isn’t available. <Link to="/reports">See all reports</Link></p>}
        {!id && [...GROUPS, ['More', reports.filter(r => !GROUPS.some(g => g[1].includes(r.id))).map(r => r.id)] as [string, string[]]].map(([name, ids]) => {
          const rs = ids.flatMap(i => reports.find(r => r.id === i) ?? [])
          return rs.length > 0 && <section key={name} className="rgroup"><h2>{name}</h2><ul>{rs.map(r => <li key={r.id}><Link to={`/reports/${r.id}?${params}`}><FileText size={26} aria-hidden /><span><b>{r.title.replace(/^Cadets - /, '')}</b>{r.description}</span></Link></li>)}</ul></section>
        })}
      </div></div>
    </Page>
  )
}

function Report({ r, unit, sub }: { r: ReportMeta; unit: number; sub: boolean }) {
  const q = useQuery<ReportResult, ApiError>({ queryKey: ['report', r.id, unit, sub], queryFn: () => apiFetch(`/api/reports/${encodeURIComponent(r.id)}?orgid=${unit}${sub ? '&descendants=1' : ''}`) })
  const [find, setFind] = useState(''), [sort, setSort] = useState<{ k: string; up: boolean } | null>(null), [max, setMax] = useState(100), [note, setNote] = useState('')
  const rows = useMemo(() => {
    const t = find.trim().toLowerCase()
    const all = (q.data?.rows ?? []).filter(row => !t || q.data!.columns.some(c => formatCell(row[c.key]).toLowerCase().includes(t)))
    if (!sort) return all
    const val = (x: Record<string, unknown>) => x[sort.k]
    return [...all].sort((a, b) => { const x = val(a), y = val(b); const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true }); return sort.up ? c : -c })
  }, [q.data, find, sort])
  if (q.isPending) return <p role="status">Putting the report together…</p>
  if (q.isError) return <p role="alert">{q.error.message}</p>
  const d = q.data
  const save = async (kind: 'csv' | 'pdf') => { try { const out = { ...d, rows }; setNote(`Saved ${kind === 'csv' ? exportReportCsv(r, out) : await exportReportPdf(r, out)}`) } catch { setNote('That didn’t save. Try again.') } }
  const meta = Object.entries(d.meta ?? {}).filter(([k, v]) => k !== 'empty' && ['string', 'number', 'boolean'].includes(typeof v))
  const notes = notesOf(d), empty = typeof d.meta?.['empty'] === 'string' ? d.meta['empty'] : null
  const words = (k: string) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase()).toLowerCase().replace(/^./, c => c.toUpperCase())
  return (
    <>
      {meta.length > 0 && <dl className="facts">{meta.map(([k, v]) => <div key={k}><dt>{words(k)}</dt><dd>{formatCell(v)}</dd></div>)}</dl>}
      <div className="filters"><label htmlFor="rf">Find in this report<input id="rf" type="search" value={find} onChange={e => setFind(e.target.value)} /></label><span role="status">{plural(rows.length, 'row')}{note && `. ${note}`}</span>
        <div className="row"><button type="button" className="btn" disabled={rows.length === 0} onClick={() => void save('pdf')}><Download size={20} aria-hidden />PDF</button><button type="button" className="btn" disabled={rows.length === 0} onClick={() => void save('csv')}><Download size={20} aria-hidden />Spreadsheet</button></div></div>
      {rows.length === 0 ? <p className="empty">{d.rows.length === 0 ? empty ?? 'Nothing to list for this unit. That’s usually good news.' : 'Nothing matches that search.'}</p> : (
        <div className="scroll"><table className="report"><thead><tr>{d.columns.map(c => <th key={c.key} scope="col" aria-sort={sort?.k === c.key ? (sort.up ? 'ascending' : 'descending') : undefined}><button type="button" onClick={() => setSort(s => ({ k: c.key, up: s?.k === c.key ? !s.up : true }))}>{c.header}</button></th>)}</tr></thead>
          <tbody>{rows.slice(0, max).map((row, i) => <tr key={i}>{d.columns.map((c, j) => { const t = formatCell(row[c.key]); const id = j === 0 || /name|member(?!Type)/i.test(c.key) ? Number(row['capid']) : 0; return <td key={c.key} data-l={c.header}>{id > 0 && /[a-z]/i.test(t) ? <Link to={`/m/${id}`}>{t}</Link> : t}</td> })}</tr>)}</tbody></table></div>)}
      {rows.length > max && <button type="button" className="btn quiet" onClick={() => setMax(99999)}>Show all {rows.length}</button>}
      {notes.length > 0 && <div className="rnotes"><h2>Reading this list</h2><ul>{notes.map(n => <li key={n}>{n}</li>)}</ul></div>}
    </>
  )
}
