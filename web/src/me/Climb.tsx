import type { CadetPath } from '@shared/recordContracts'
import { Aircraft } from '../art/Aircraft'
import { RIBBON_ART } from '../art/ribbons'
import { day } from '../lib'

const SHORT: Record<number, string> = { 4: 'Wright Brothers', 10: 'Mitchell', 14: 'Earhart', 20: 'Eaker', 21: 'Spaatz' }
const PHASES = [
  { n: 'I', name: 'Learning', from: 0, to: 4 }, { n: 'II', name: 'Leadership', from: 4, to: 10 },
  { n: 'III', name: 'Command', from: 10, to: 14 }, { n: 'IV', name: 'Executive', from: 14, to: 20 },
]

/** Where each of the 21 steps sits in the sky, shared by one cadet's climb and a whole unit's. */
export function course(width: number, H: number) {
  const W = Math.max(320, width)
  const small = W < 760
  const left = small ? 18 : Math.max(48, (W - 1240) / 2 + 30), right = small ? 26 : Math.max(70, (W - 1240) / 2 + 50)
  const ground = H - (small ? 46 : 64)
  const top = small ? 74 : 96
  const at = (i: number) => {
    const t = i / 21
    return { x: left + t * (W - left - right), y: ground - 26 - (ground - 26 - top) * Math.pow(t, small ? 1.4 : 2) }
  }
  const line = (a: number, b: number) => Array.from({ length: (b - a) * 6 + 1 }, (_, k) => { const p = at(a + k / 6); return `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}` }).join('')
  return { small, ground, at, line }
}

/** The whole cadet program as one climb. The aircraft is where you are today. */
export function Climb({ path, width: W, height: H }: { path: CadetPath; width: number; height: number }) {
  const { small, ground, at, line } = course(W, H)
  const here = path.steps.filter(s => s.state === 'done').length
  const p = at(here), q = at(Math.min(21, here + 1)), o = at(Math.max(0, here - 1))
  const angle = (Math.atan2(q.y - o.y, q.x - o.x) * 180) / Math.PI
  const plane = small ? 78 : 164
  return (
    <svg className="climb" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${here} of 21 steps in the cadet program complete. Phase ${path.phase ?? ''} ${path.phaseName ?? ''}.`}>
      <Clouds W={W} H={H} />
      <path d={line(0, 21)} fill="none" stroke="#fff" strokeWidth={small ? 2.5 : 3.5} strokeDasharray="2 9" strokeLinecap="round" opacity=".95" />
      <path d={line(0, here)} fill="none" stroke="#001871" strokeWidth={small ? 7 : 10} strokeLinecap="round" opacity=".22" />
      <path d={line(0, here)} fill="none" stroke="#fff" strokeWidth={small ? 4 : 6} strokeLinecap="round" />
      {path.steps.map(s => {
        const c = at(s.id)
        const done = s.state === 'done'
        const r = s.milestone ? (small ? 6 : 9) : small ? 3.4 : 5
        return <g key={s.id}><title>{`${s.name}, ${s.grade}${s.approved ? `, ${day(s.approved)}` : ''}`}</title><circle cx={c.x} cy={c.y} r={r} fill={done ? '#fff' : '#1c4fae'} stroke={done ? '#001871' : '#fff'} strokeWidth={s.milestone ? 3 : 2} /></g>
      })}
      <Milestones W={W} H={H} earned={here} />
      <Aircraft x={Math.max(p.x, plane / 2 + 6)} y={p.y - (small ? 9 : 20)} width={plane} angle={Math.max(-26, angle * 0.75)} />
      <PhaseBar W={W} H={H} now={path.phase} />
    </svg>
  )
}

const MARKS = [{ id: 4, ribbon: 'wright' }, { id: 10, ribbon: 'mitchell' }, { id: 14, ribbon: 'earhart' }, { id: 20, ribbon: 'eaker' }, { id: 21, ribbon: 'spaatz' }]
/** The five milestone ribbons along the climb. */
export function Milestones({ W, H, earned, below }: { W: number; H: number; earned: number; below?: boolean }) {
  const { small, at } = course(W, H)
  return <>{MARKS.map(s => {
        const c = at(s.id)
        const w = small ? 34 : 66, h = w * 0.273
        const flip = s.id === 21
        const eaker = s.id === 20
        const x = below ? c.x - w / 2 : eaker ? c.x - w - (small ? 10 : 20) : small && flip ? Math.min(c.x - w / 2, W - w - 6) : c.x - w / 2
        const y = below ? c.y + (small ? 11 : 15) : eaker ? c.y - h / 2 - (small ? 6 : 8) : c.y - (small ? 24 : 46)
        const lit = s.id <= earned
        let sx = x
        return (
          <g key={s.id} opacity={lit ? 1 : 0.92}><title>{SHORT[s.id]}</title>
            <rect x={x - 1.5} y={y - 1.5} width={w + 3} height={h + 3} fill="#fff" />
            {RIBBON_ART[s.ribbon]!.map(([color, sw], i) => { const r = <rect key={i} x={sx} y={y} width={(sw * w) / 100 + 0.2} height={h} fill={color} />; sx += (sw * w) / 100; return r })}
            {!small && !below && <text x={x + w / 2} y={y - 10} textAnchor="middle" className="c-label">{SHORT[s.id]}</text>}
          </g>
        )
  })}</>
}

export function PhaseBar({ W, H, now }: { W: number; H: number; now: number | null }) {
  const { small, ground, at } = course(W, H)
  return <>{PHASES.map((ph, i) => {
    const a = at(ph.from).x, b = at(ph.to).x, on = now === i + 1
    return (
      <g key={ph.n} className={on ? 'phase on' : 'phase'}>
        <rect x={a + 3} y={ground + (small ? 10 : 14)} width={b - a - 6} height={on ? 7 : 4} rx="2" />
        <text x={a + 4} y={ground + (small ? 34 : 44)}>{small && !on ? ph.n : `Phase ${ph.n}`}{!small && <tspan dx="7">{ph.name}</tspan>}</text>
      </g>
    )
  })}</>
}

export function Clouds({ W, H }: { W: number; H: number }) {
  const puff = (x: number, y: number, s: number, o: number, k: number) => (
    <path key={k} transform={`translate(${x} ${y}) scale(${s})`} opacity={o} fill="#fff"
      d="M0 40C-14 40 -16 22 -2 20 -2 6 18 0 28 10 36 -6 64 -6 70 12 84 6 98 16 94 28 106 30 104 40 94 40Z" />
  )
  return <g aria-hidden>
    {puff(W * 0.56, H * 0.16, 1.5, 0.2, 1)}{puff(W * 0.8, H * 0.44, 2.3, 0.28, 2)}{puff(W * 0.47, H * 0.6, 1.5, 0.26, 3)}
    {puff(W * 0.02, H * 0.46, 1.2, 0.22, 4)}{puff(W * 0.63, H * 0.62, 1.3, 0.34, 5)}
    <path d={`M0 ${H - 62}Q${W * 0.1} ${H - 92} ${W * 0.22} ${H - 66}T${W * 0.45} ${H - 74}T${W * 0.7} ${H - 64}T${W} ${H - 82}V${H}H0Z`} fill="#fff" opacity=".5" />
    <path d={`M0 ${H - 44}Q${W * 0.14} ${H - 72} ${W * 0.3} ${H - 48}T${W * 0.62} ${H - 52}T${W} ${H - 48}V${H}H0Z`} fill="#fff" />
  </g>
}
