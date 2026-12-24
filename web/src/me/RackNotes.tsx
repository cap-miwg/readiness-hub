import { useState } from 'react'
import type { MemberRecord, Ribbon as Worn } from '@shared/recordContracts'
import { Ribbon } from '../art/Ribbon'
import { RIBBON_ART } from '../art/ribbons'
import { monthYear } from '../lib'

/** Why each ribbon is on the rack, what a former cadet no longer wears, and what to ask about. */
export function RackNotes({ r }: { r: MemberRecord }) {
  const { worn, asCadet, check, earlierCadet } = r.rack
  const me = r.member.self
  const [wide] = useState(() => typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 900px)').matches)
  const added = worn.filter(w => w.basis === 'rules').length
  return (
    <div className="racknotes">
      <details open={wide}><summary>{wide ? 'All' : 'See all'} {worn.length} ribbons</summary>
        <ul className="rlist">{worn.map(w => <Row key={w.id} w={w} />)}</ul></details>
      {added > 0 && <p className="cap">Ribbons marked “from the record” aren’t listed as ribbons in eServices. {me ? 'Your' : 'Their'} activities, ratings and dates there show {me ? 'you' : 'they'} earned them.</p>}
      {(asCadet.length > 0 || earlierCadet > 0) && (
        <>
          <h3>Earned as a cadet</h3>
          <p>Senior members don’t wear these. {me ? 'You' : 'They'} still earned them.</p>
          <ul className="rlist past">
            {asCadet.map(w => <Row key={w.id} w={w} />)}
            {earlierCadet > 0 && <li><span className="more" aria-hidden>+{earlierCadet}</span><div><b>{earlierCadet === 1 ? 'One earlier cadet program ribbon' : `${earlierCadet} earlier cadet program ribbons`}</b><span>A senior wears only the highest cadet award</span></div></li>}
          </ul>
        </>
      )}
      {check.length > 0 && (
        <>
          <h3>Worth checking</h3>
          <ul className="rlist">{check.map(c => <li key={c.id}>{RIBBON_ART[c.id] ? <Ribbon id={c.id} label="" faded /> : <span />}<div><b>{c.name}</b><span>{c.why}</span></div></li>)}</ul>
        </>
      )}
      <p className="cap">Something missing? eServices doesn’t hold every award. {me ? 'Your' : 'The unit’s'} personnel officer can add one, using CAPF 2a for activity and service ribbons. Military ribbons go above these and aren’t shown.</p>
    </div>
  )
}

function Row({ w }: { w: Worn }) {
  const when = w.last ? `${w.first !== w.last && w.first ? `${monthYear(w.first)} to ` : ''}${monthYear(w.last)}` : ''
  return (
    <li>
      <Ribbon id={w.id} devices={w.devices} label="" />
      <div><b>{w.name}{w.count > 1 && w.id !== 'red-service' && w.id !== 'leadership' && <em> ×{w.count}</em>}</b><span>{[w.why, when].filter(Boolean).join('. ')}{w.basis === 'rules' && <i>From the record</i>}</span></div>
    </li>
  )
}
