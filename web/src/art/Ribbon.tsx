import type { Ribbon as Worn, RibbonDevice } from '@shared/recordContracts'
import { RIBBON_ART, RIBBON_TEXT } from './ribbons'

const H = 27.3 // 1 3/8 by 3/8 inch

const METAL = { bronze: '#c98a4a', silver: '#eef1f7', gold: '#f0c94a' } as const
const WORDS: Record<string, string> = { 'bronze-clasp': 'bronze clasp', 'silver-clasp': 'silver clasp', 'bronze-star': 'bronze star', 'silver-star': 'silver star', 'gold-star': 'gold star' }
/** "silver star, 2 bronze clasps" */
export function deviceWords(devices: readonly RibbonDevice[]): string {
  const n = new Map<string, number>()
  for (const d of devices) { const w = WORDS[d] ?? `${d}-year device`; n.set(w, (n.get(w) ?? 0) + 1) }
  return [...n].map(([w, c]) => (c > 1 ? `${c} ${w}s` : w)).join(', ')
}

/** One ribbon bar, cloth and all. `faded` is the not-yet-earned outline. */
export function Ribbon({ id, label, faded = false, devices = [] }: { id: string; label: string; faded?: boolean; devices?: readonly RibbonDevice[] }) {
  const art = RIBBON_ART[id]
  if (!art) return null
  let x = 0
  const text = RIBBON_TEXT[id]
  return (
    <svg className={faded ? 'ribbon faded' : 'ribbon'} viewBox={`0 0 100 ${H}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {label && <title>{label}</title>}
      {art.map(([c, w], i) => {
        const r = <rect key={i} x={x} width={w + 0.25} height={H} fill={c} />
        x += w
        return r
      })}
      <rect width="100" height={H} fill="url(#rib-weave)" />
      <rect width="100" height={H} fill="url(#rib-light)" />
      {text && <text x="50" y="20" textAnchor="middle" fontSize="18" fontWeight="700" fontStyle="italic" fill={text.color}>{text.text}</text>}
      {devices.map((d, i) => {
        const cx = 50 + (i - (devices.length - 1) / 2) * 15.5
        const [metal, shape] = d.split('-') as [keyof typeof METAL, string | undefined]
        if (shape === 'star') return <Star key={i} x={cx} y={H / 2} r={7} fill={METAL[metal]} />
        if (shape === 'clasp') return <path key={i} d={`M${cx} ${H / 2 - 5.5} l5.6 10 h-11.2z`} fill={METAL[metal]} stroke="#0007" strokeWidth=".7" />
        return <text key={i} x="50" y="20.5" textAnchor="middle" fontSize="19" fontWeight="700" fill={METAL.bronze} stroke="#2a1500" strokeWidth=".6" paintOrder="stroke">{d}</text>
      })}
    </svg>
  )
}

function Star({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  const p = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * 0.42 : r
    return `${(x + q * Math.cos(a)).toFixed(2)},${(y + q * Math.sin(a)).toFixed(2)}`
  }).join(' ')
  return <polygon points={p} fill={fill} stroke="#000b" strokeWidth=".9" />
}

/** Shared gradients; render once near the root. */
export function ArtDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <pattern id="rib-weave" width="100" height="1.3" patternUnits="userSpaceOnUse"><rect width="100" height=".55" fill="#000" opacity=".09" /></pattern>
        <linearGradient id="rib-light" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".22" /><stop offset=".35" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".2" /></linearGradient>
        <linearGradient id="silver" x2="1" y2="1"><stop stopColor="#fff" /><stop offset=".45" stopColor="#c3c8d2" /><stop offset=".6" stopColor="#eef0f5" /><stop offset="1" stopColor="#8b92a1" /></linearGradient>
        <linearGradient id="gold" x2="1" y2="1"><stop stopColor="#fff0b8" /><stop offset=".45" stopColor="#d9a92f" /><stop offset=".62" stopColor="#f8dc7d" /><stop offset="1" stopColor="#a57814" /></linearGradient>
      </defs>
    </svg>
  )
}

/** The rack: rows of three, short row on top, highest precedence first. */
export function Rack({ ribbons, perRow = 3 }: { ribbons: readonly Worn[]; perRow?: number }) {
  const shown = ribbons.filter(r => RIBBON_ART[r.id])
  const top = shown.length % perRow
  const rows: Worn[][] = top ? [shown.slice(0, top)] : []
  for (let i = top; i < shown.length; i += perRow) rows.push(shown.slice(i, i + perRow))
  return (
    <div className="rack" role="group" aria-label={`${shown.length} ribbons`}>
      {rows.map((row, i) => (
        <div key={i} className="rack-row" style={{ ['--per' as string]: perRow }}>
          {row.map(r => <Ribbon key={r.id} id={r.id} devices={r.devices} label={[r.name, deviceWords(r.devices)].filter(Boolean).join(', ')} />)}
        </div>
      ))}
    </div>
  )
}
