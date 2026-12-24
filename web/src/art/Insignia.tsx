import type { ReactNode } from 'react'

/*
 * Grade insignia drawn from CAPR 39-1 Attachment 5 (figures A5-1, A5-4, A5-5,
 * A5-6) and the Cadet Guide grade chart. Drawn here, not copied, so they stay
 * sharp at any size and weigh almost nothing.
 */

const NAVY = '#20255f'
const CLOTH = '#e3e5ea'

const CADET_STRIPES: Record<string, [side: number, rocker: boolean, top: number]> = {
  'C/AMN': [1, false, 0], 'C/A1C': [2, false, 0], 'C/SRA': [3, false, 0], 'C/SSGT': [4, false, 0],
  'C/TSGT': [4, true, 0], 'C/MSGT': [4, true, 1], 'C/SMSGT': [4, true, 2], 'C/CMSGT': [4, true, 3],
}
const CADET_OFFICER: Record<string, [n: number, shape: 'disc' | 'lozenge']> = {
  'C/2D LT': [1, 'disc'], 'C/1ST LT': [2, 'disc'], 'C/CAPT': [3, 'disc'],
  'C/MAJ': [1, 'lozenge'], 'C/LT COL': [2, 'lozenge'], 'C/COL': [3, 'lozenge'],
}
const NCO: Record<string, [lower: number, top: number]> = { SSGT: [4, 0], TSGT: [5, 0], MSGT: [5, 1], SMSGT: [5, 2], CMSGT: [5, 3] }
const FLIGHT: Record<string, number> = { FO: 1, TFO: 2, SFO: 3 }

const WORDS: Record<string, string> = {
  AMN: 'Airman', A1C: 'Airman First Class', SRA: 'Senior Airman', SSGT: 'Staff Sergeant', TSGT: 'Technical Sergeant', MSGT: 'Master Sergeant',
  SMSGT: 'Senior Master Sergeant', CMSGT: 'Chief Master Sergeant', '2D LT': 'Second Lieutenant', '1ST LT': 'First Lieutenant', CAPT: 'Captain',
  MAJ: 'Major', 'LT COL': 'Lieutenant Colonel', COL: 'Colonel', FO: 'Flight Officer', TFO: 'Technical Flight Officer', SFO: 'Senior Flight Officer', SM: 'Senior Member',
}
/** CAPWATCH writes cadet officer grades without the space: C/2dLt. */
const norm = (grade: string) => grade.trim().toUpperCase().replace(/^(C\/)(2D|1ST)LT$/, '$1$2 LT').replace(/^C\/LTCOL$/, 'C/LT COL')
export function gradeWords(grade: string): string {
  const g = norm(grade)
  if (g === 'CADET' || g === 'C/AB') return 'Cadet Airman Basic'
  return g.startsWith('C/') ? `Cadet ${WORDS[g.slice(2)] ?? grade.slice(2)}` : (WORDS[g] ?? grade)
}

export function Insignia({ grade }: { grade: string }) {
  const g = norm(grade)
  const label = gradeWords(grade)
  const wrap = (box: string, kids: ReactNode) => <svg className="insignia" viewBox={box} role="img" aria-label={label}><title>{label}</title>{kids}</svg>

  const cs = CADET_STRIPES[g]
  if (cs) return wrap(...cadetChevron(...cs))
  const co = CADET_OFFICER[g]
  if (co) {
    const [n, shape] = co
    const w = shape === 'disc' ? 66 : 62
    return wrap(`-3 -3 ${n * w + 4} ${shape === 'disc' ? 70 : 100}`, Array.from({ length: n }, (_, i) => shape === 'disc'
      ? <g key={i} transform={`translate(${i * w})`}><circle cx="32" cy="32" r="31" fill="url(#silver)" stroke="#767d8c" strokeWidth="1.4" /><circle cx="32" cy="32" r="23.5" fill="#c9cdd6" stroke="#8d94a3" />{Array.from({ length: 9 }, (_, k) => <path key={k} d={`M${32 - Math.sqrt(Math.max(0, 529 - (k * 5 - 20) ** 2))} ${12 + k * 5} H${32 + Math.sqrt(Math.max(0, 529 - (k * 5 - 20) ** 2))}`} stroke="#fff" strokeWidth="1.4" opacity=".65" />)}</g>
      : <g key={i} transform={`translate(${i * w})`}><path d="M30 0 60 47 30 94 0 47Z" fill="url(#silver)" stroke="#767d8c" strokeWidth="1.4" /><path d="M30 14 51 47 30 80 9 47Z" fill="#c9cdd6" stroke="#8d94a3" />{Array.from({ length: 9 }, (_, k) => { const y = 23 + k * 6; const h = 21 * (1 - Math.abs(y - 47) / 33); return <path key={k} d={`M${30 - h} ${y}H${30 + h}`} stroke="#fff" strokeWidth="1.4" opacity=".65" /> })}</g>))
  }
  const nco = NCO[g]
  if (nco) return wrap(...seniorChevron(...nco))
  if (g in FLIGHT) return wrap('0 0 80 130', <><path d="M8 2H72L79 128H1Z" fill="#5b5a5e" /><text x="40" y="32" textAnchor="middle" fill="#e3e5ea" fontSize="17" fontWeight="700" letterSpacing="1">CAP</text>{Array.from({ length: FLIGHT[g]! }, (_, i) => <rect key={i} x="2" y={108 - i * 15} width="76" height="8" fill="url(#silver)" />)}</>)
  const bar = (x: number, fill: string) => <rect x={x} y="2" width="30" height="86" rx="1.5" fill={`url(#${fill})`} stroke="#0005" />
  if (g === '2D LT') return wrap('0 0 34 90', bar(2, 'gold'))
  if (g === '1ST LT') return wrap('0 0 34 90', bar(2, 'silver'))
  if (g === 'CAPT') return wrap('0 0 88 90', <><path d="M30 18H60V26H30ZM30 64H60V72H30Z" fill="url(#silver)" stroke="#0004" />{bar(2, 'silver')}{bar(56, 'silver')}</>)
  if (g === 'MAJ' || g === 'LT COL') return wrap('-52 -52 104 116', <OakLeaf fill={g === 'MAJ' ? 'gold' : 'silver'} vein={g === 'MAJ' ? '#8a6410' : '#747b8a'} />)
  if (g === 'COL') return wrap('0 0 150 84', <Eagle />)
  // No grade insignia is worn: Cadet Airman Basic, Senior Member without grade.
  return wrap('0 0 100 100', <><circle cx="50" cy="50" r="48" fill={NAVY} /><path d="M50 14 84 73H16Z" fill="#fff" /><g transform="translate(50 54) scale(.62)" fill="#ba0c2f"><Prop /></g></>)
}

/** CAP's three-blade propeller, centered on 0,0, about 60 units across. */
function Prop() {
  return <>{[0, 120, 240].map(a => <path key={a} transform={`rotate(${a})`} d="M0 0C-4 -10 -6.5 -30 -4.5 -46Q0 -52 4.5 -46C6.5 -30 4 -10 0 0Z" />)}<circle r="6" /></>
}

function cadetChevron(side: number, rocker: boolean, top: number): [string, ReactNode] {
  const pitch = 27, h = 16, y0 = top ? 62 + top * 32 + 34 : 0
  const n = side + (rocker ? 1 : 0)
  const bottom = y0 + n * pitch + 10
  const shieldTop = y0 - (side < 3 ? 14 : 2)
  const foot = Math.max(bottom + 48, shieldTop + 158)
  const drop = n < 4 ? 22 : 30
  const outline = top
    ? `M120 -16Q142 28 240 62V${bottom}Q170 ${bottom + 22} 120 ${foot + 12}Q70 ${bottom + 22} 0 ${bottom}V62Q98 28 120 -16Z`
    : side < 4 && !rocker
      ? `M0 ${y0 - 12}Q56 ${y0 - 6} 84 ${y0 + 16}H156Q184 ${y0 - 6} 240 ${y0 - 12}V${bottom - 6}Q190 ${bottom} 150 ${bottom + drop}H90Q50 ${bottom} 0 ${bottom - 6}Z`
      : `M0 ${y0 - 12}Q56 ${y0 - 6} 84 ${y0 + 16}H156Q184 ${y0 - 6} 240 ${y0 - 12}V${bottom}Q186 ${bottom + 14} 160 ${foot - 14}Q120 ${foot + 26} 80 ${foot - 14}Q54 ${bottom + 14} 0 ${bottom}Z`
  const stripes = Array.from({ length: side }, (_, i) => {
    const y = y0 + i * pitch
    return <g key={i} fill="#f4f4ee"><path d={`M12 ${y}Q56 ${y + 5} 86 ${y + 26}V${y + 26 + h}Q56 ${y + 5 + h} 12 ${y + h}Z`} /><path d={`M228 ${y}Q184 ${y + 5} 154 ${y + 26}V${y + 26 + h}Q184 ${y + 5 + h} 228 ${y + h}Z`} /></g>
  })
  const ry = y0 + side * pitch
  return [`-4 ${top ? -22 : Math.min(y0 - 16, shieldTop - 6)} 248 ${foot + 24 - (top ? -22 : Math.min(y0 - 16, shieldTop - 6))}`, <>
    <path d={outline} fill={NAVY} stroke="#c9cdd8" strokeWidth="3.5" strokeLinejoin="round" />
    {Array.from({ length: top }, (_, i) => { const y = 74 + i * 32; return <path key={i} d={`M12 ${y}Q102 ${y - 34} 120 ${y - 70}Q138 ${y - 34} 228 ${y}V${y + h}Q138 ${y - 34 + h} 120 ${y - 68 + h + 10}Q102 ${y - 34 + h} 12 ${y + h}Z`} fill="#f4f4ee" /> })}
    {stripes}
    {rocker && <path d={`M12 ${ry}Q62 ${ry + 6} 84 ${foot - 26}Q120 ${foot + 6} 156 ${foot - 26}Q178 ${ry + 6} 228 ${ry}V${ry + h}Q184 ${ry + 14 + h} 160 ${foot - 14}Q120 ${foot + 20} 80 ${foot - 14}Q56 ${ry + 14 + h} 12 ${ry + h}Z`} fill="#f4f4ee" />}
    <g transform={`translate(54 ${shieldTop})`}>
      <path d="M8 0H124Q118 18 126 36Q140 66 126 100Q110 130 66 150Q22 130 6 100Q-8 66 6 36Q14 18 8 0Z" fill="#b51f2e" stroke="#eef0f4" strokeWidth="5" strokeLinejoin="round" />
      <path d="M8 0H124Q118 18 126 36L130 50H2L6 36Q14 18 8 0Z" fill={NAVY} />
      <path d="M22 50V122M40 50V136M57 50V146M75 50V146M92 50V136M110 50V122" stroke="#f4f4ee" strokeWidth="4.5" />
      <path d="M2 50H130" stroke="#eef0f4" strokeWidth="2.5" />
      {[[16, 12], [32, 12], [48, 12], [84, 12], [100, 12], [116, 12], [26, 26], [42, 26], [90, 26], [106, 26], [16, 40], [32, 40], [48, 40], [84, 40], [100, 40], [116, 40]].map(([x, y], i) => <path key={i} transform={`translate(${x} ${y})`} d="M0 -5.6 1.4 -1.7 5.4 -1.7 2.2 .8 3.4 4.8 0 2.4 -3.4 4.8 -2.2 .8 -5.4 -1.7 -1.4 -1.7Z" fill="#f4f4ee" />)}
      <g transform="translate(66 72) scale(1.12)" fill="#f7f7f2" stroke={NAVY} strokeWidth="1.2"><Prop /></g>
    </g>
  </>]
}

function seniorChevron(lower: number, top: number): [string, ReactNode] {
  const pitch = 34, sw = 20
  const first = top ? 104 + (top - 1) * pitch : 0 // center line of the last upper chevron at the edge
  const y1 = top ? first + 76 : 66 // first lower stripe at the edge
  const last = y1 + (lower - 1) * pitch
  const foot = last + 92
  const outline = top
    ? `M120 0Q140 48 240 84V${last + 22}Q182 ${last + 50} 156 ${foot - 4}Q120 ${foot + 34} 84 ${foot - 4}Q58 ${last + 50} 0 ${last + 22}V84Q100 48 120 0Z`
    : `M0 22Q120 -22 240 22V${last + 22}Q182 ${last + 50} 156 ${foot - 4}Q120 ${foot + 34} 84 ${foot - 4}Q58 ${last + 50} 0 ${last + 22}Z`
  const circleY = y1 + 88
  const clip = `nco-${lower}-${top}`
  return [`-3 ${top ? -4 : -6} 246 ${foot + 26}`, <>
    <path d={outline} fill={NAVY} stroke="#8d93ad" strokeWidth="2.5" />
    <clipPath id={clip}><rect x="13" y="-20" width="214" height="700" /></clipPath>
    <g fill="none" stroke={CLOTH} strokeWidth={sw} clipPath={`url(#${clip})`}>
      {Array.from({ length: top }, (_, i) => { const y = 106 + i * pitch; return <path key={i} d={`M4 ${y}Q98 ${y - 34} 120 ${y - 74}Q142 ${y - 34} 236 ${y}`} strokeLinejoin="miter" /> })}
      {Array.from({ length: lower }, (_, i) => { const y = y1 + i * pitch; return <path key={i} d={`M4 ${y - 3}Q58 ${y + 20} 88 ${y + 62}Q120 ${y + 96} 152 ${y + 62}Q182 ${y + 20} 236 ${y - 3}`} /> })}
    </g>
    <circle cx="120" cy={circleY} r="52" fill={NAVY} />
    <g transform={`translate(120 ${circleY + 4}) scale(.92)`} fill={CLOTH}><Prop /></g>
    <text x="120" y={top ? first + 46 : 44} textAnchor="middle" fill={CLOTH} fontFamily="Rajdhani, sans-serif" fontSize="42" fontWeight="700" letterSpacing="2">CAP</text>
  </>]
}

function OakLeaf({ fill, vein }: { fill: 'gold' | 'silver'; vein: string }) {
  const lobes = [0, 51, -51, 103, -103, 146, -146]
  return <>
    <path d="M-4 40 -7 62H7L4 40Z" fill={`url(#${fill})`} stroke="#0004" />
    {lobes.map((a, i) => <path key={i} transform={`rotate(${a})`} d="M0 2C-12 -8 -19 -22 -16 -34Q-13 -44 0 -51Q13 -44 16 -34C19 -22 12 -8 0 2Z" fill={`url(#${fill})`} stroke="#0003" />)}
    {lobes.map((a, i) => <path key={i} transform={`rotate(${a})`} d="M0 0V-42M0 -16L-8 -26M0 -16L8 -26" stroke={vein} strokeWidth="1.6" fill="none" />)}
  </>
}

function Eagle() {
  return <g fill="url(#silver)" stroke="#5f6675" strokeWidth="1.2">
    <path d="M66 30C48 26 26 20 6 4 8 18 14 26 22 31L12 30C18 38 26 43 36 45L28 46C38 53 52 55 64 52ZM84 30C102 26 124 20 144 4 142 18 136 26 128 31L138 30C132 38 124 43 114 45L122 46C112 53 98 55 86 52Z" />
    <path d="M66 58 54 78H96L84 58Z" /><path d="M60 26H90V48Q88 60 75 66 62 60 60 48Z" /><path d="M60 26H90V35H60Z" fill="#7c8496" />
    <path d="M70 26C66 18 68 9 75 7 81 6 85 10 86 14L92 17 85 19C84 22 82 24 82 26Z" />
  </g>
}
