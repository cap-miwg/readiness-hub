import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, X } from 'lucide-react'
import type { Board } from '@shared/boardContracts'
import { useMe } from '../api/client'
import { unitName } from '../lib'
import { RecordDate } from '../me/shared'
import { Page } from '../shell/Page'
import { flatten, isCommand, useBoard } from './useBoard'

type Use = ReturnType<typeof useBoard>

/** Unit name, where it sits, and the way to another one. Shared by every unit page. */
export function UnitHead({ u, board, title, sub, children }: { u: Use; board: Board; title: string; sub: ReactNode; children?: ReactNode }) {
  const [pick, setPick] = useState(false)
  const keep = useLocation().pathname.replace(/^\/unit\/\d+/, '')
  return (
    <div className="hero-copy">
      <div className="unitline">
        <button type="button" className="unitbtn" onClick={() => setPick(true)} aria-haspopup="dialog"><b>{unitName(board.org.name)}</b><ChevronDown size={24} aria-hidden /><span className="vh">Change unit</span></button>
        <span>{board.org.label.split('-').slice(1).join('-')}{board.org.city && !unitName(board.org.name).includes(board.org.city) && ` in ${board.org.city}`}{board.org.parent && <>, <Link to={`/unit/${board.org.parent.orgid}${keep}`}>{unitName(board.org.parent.name)}</Link></>}</span>
        {u.canSub && <label className="switch"><input id="sub" type="checkbox" checked={u.sub} onChange={e => u.setSub(e.target.checked)} />Include units below</label>}
      </div>
      <h1>{title}</h1>
      <p className="sub">{sub}</p>
      <RecordDate asOf={board.asOf} brief />
      {children}
      {pick && <UnitPicker u={u} keep={keep} onClose={() => setPick(false)} />}
    </div>
  )
}

function UnitPicker({ u, keep, onClose }: { u: Use; keep: string; onClose: () => void }) {
  const [q, setQ] = useState('')
  const go = useNavigate()
  const me = useMe()
  const all = u.orgs.data ? flatten(u.orgs.data.tree) : []
  const term = q.trim().toLowerCase()
  const shown = term ? all.filter(o => `${unitName(o.name)} ${o.name} ${o.city ?? ''} ${o.wing ?? ''}-${o.unit}`.toLowerCase().includes(term)) : all
  const home = all.find(o => o.orgid === me.data?.homeOrgid)
  const open = (id: number) => { onClose(); go(`/unit/${id}${keep}`) }
  return (
    <dialog className="sheet picker" ref={d => { if (d && !d.open) d.showModal() }} onClose={onClose} aria-labelledby="pick-h">
      <div className="row between"><h2 id="pick-h">Choose a unit</h2><button type="button" className="icon-btn dark" onClick={onClose} aria-label="Close"><X size={28} aria-hidden /></button></div>
      <label htmlFor="pick-q" className="vh">Search units</label>
      <input id="pick-q" autoFocus placeholder="Name, town or number, such as Monroe or 063" value={q} onChange={e => setQ(e.target.value)} />
      <ul>
        {!term && home && <li><button type="button" className="mine" onClick={() => open(home.orgid)}><b>{unitName(home.name)}</b><span>Your unit</span></button></li>}
        {shown.map(o => <li key={o.orgid} style={{ ['--d' as string]: term ? 0 : o.depth }}><button type="button" className={isCommand(o.type) ? 'hq' : undefined} aria-current={o.orgid === u.orgid || undefined} onClick={() => open(o.orgid)}><b>{unitName(o.name)}{o.city && !unitName(o.name).includes(o.city) && <em>{o.city}</em>}</b><span>{o.unit.padStart(3, '0')}</span></button></li>)}
        {shown.length === 0 && <li className="none">No unit matches “{q}”.</li>}
      </ul>
    </dialog>
  )
}

/** Handles waiting and failure once, so the pages only describe the good case. */
export function WithBoard({ children }: { children: (b: Board, u: Use) => ReactNode }) {
  const u = useBoard()
  const [pick, setPick] = useState(false)
  const err = u.board.error ?? u.orgs.error
  const empty = u.orgs.error?.status === 404
  const unknown = !empty && (!u.valid || err?.status === 404 || err?.status === 400)
  if (err || !u.valid) return (
    <Page kind="unit" asOf={null}><div className="coat short"><div className="wrap hero"><div className="hero-copy">
      <h1>{empty ? 'No records are loaded yet' : unknown ? 'That unit isn’t in these records' : 'We couldn’t open this unit'}</h1>
      <p className="sub">{empty ? 'An administrator can load the first CAPWATCH file from the Admin page.' : unknown ? 'The address may be old, or the unit may belong to another wing.' : err?.message}</p>
      <div className="row">{!unknown && <button type="button" className="btn light" onClick={() => { void u.orgs.refetch(); void u.board.refetch() }}>Try again</button>}{u.orgs.data && <button type="button" className="btn light" onClick={() => setPick(true)}>Choose a unit</button>}</div>
    </div>{pick && <UnitPicker u={u} keep="" onClose={() => setPick(false)} />}</div></div></Page>
  )
  if (!u.board.data) return <Page kind="unit" asOf={null}><div className="coat short" aria-busy="true"><div className="wrap hero"><p className="sub" role="status">Forming up…</p></div></div></Page>
  return <>{children(u.board.data, u)}</>
}
