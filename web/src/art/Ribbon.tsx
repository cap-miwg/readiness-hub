import type { RibbonOnRecord } from '@shared/recordContracts'
import { RIBBON_ART, RIBBON_TEXT } from './ribbons'

const H = 27.3 // 1 3/8 by 3/8 inch

/** One ribbon bar, cloth and all. `faded` is the not-yet-earned outline. */
export function Ribbon({ id, label, faded = false, count = 1, star = null }: {
  id: string; label: string; faded?: boolean; count?: number; star?: 'bronze' | 'silver' | null
}) {
  const art = RIBBON_ART[id]
  if (!art) return null
  let x = 0
  const text = RIBBON_TEXT[id]
  // A silver clasp stands for five bronze (CAPR 39-3); at most four devices show.
  const extra = Math.max(0, count - 1)
  const clasps = [...Array<string>(Math.floor(extra / 5)).fill('#e4e7ee'), ...Array<string>(extra % 5).fill('#b9793a')].slice(0, 4)
  return (
    <svg className={faded ? 'ribbon faded' : 'ribbon'} viewBox={`0 0 100 ${H}`} role="img" aria-label={label}>
      <title>{label}</title>
      {art.map(([c, w], i) => {
        const r = <rect key={i} x={x} width={w + 0.25} height={H} fill={c} />
        x += w
        return r
      })}
      <rect width="100" height={H} fill="url(#rib-weave)" />
      <rect width="100" height={H} fill="url(#rib-light)" />
      {text && <text x="50" y="20" textAnchor="middle" fontSize="18" fontWeight="700" fontStyle="italic" fill={text.color}>{text.text}</text>}
      {star && <Star x={50} y={H / 2} r={7} fill={star === 'silver' ? '#eef1f7' : '#c98a4a'} />}
      {clasps.map((c, i) => {
        const cx = 50 + (i - (clasps.length - 1) / 2) * 13
        return <path key={i} d={`M${cx} ${H / 2 - 5.5} l5.6 10 h-11.2z`} fill={c} stroke="#0006" strokeWidth=".7" />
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
  return <polygon points={p} fill={fill} stroke="#0007" strokeWidth=".7" />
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
export function Rack({ ribbons, perRow = 3 }: { ribbons: readonly RibbonOnRecord[]; perRow?: number }) {
  const shown = ribbons.filter(r => RIBBON_ART[r.id])
  const top = shown.length % perRow
  const rows: RibbonOnRecord[][] = top ? [shown.slice(0, top)] : []
  for (let i = top; i < shown.length; i += perRow) rows.push(shown.slice(i, i + perRow))
  return (
    <div className="rack" role="group" aria-label={`${shown.length} ribbons on record`}>
      {rows.map((row, i) => (
        <div key={i} className="rack-row" style={{ ['--per' as string]: perRow }}>
          {row.map(r => <Ribbon key={r.id} id={r.id} count={r.count} star={r.star} label={r.count > 1 ? `${r.name}, ${r.count} times` : r.name} />)}
        </div>
      ))}
    </div>
  )
}
