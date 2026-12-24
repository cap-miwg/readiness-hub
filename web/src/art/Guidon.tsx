/** A unit guidon on its staff: blue swallowtail, the 1941 insignia, the unit number. */
export function Guidon({ label }: { label: string }) {
  const [wing, unit] = label.split('-').slice(-2)
  return (
    <svg className="guidon" viewBox="0 0 440 420" role="img" aria-label={`Guidon of ${wing}-${unit}`}>
      <defs>
        <linearGradient id="gd-cloth" x2="1" y2=".12"><stop stopColor="#0a2a95" /><stop offset=".22" stopColor="#1f49c4" /><stop offset=".42" stopColor="#0b2a93" /><stop offset=".66" stopColor="#2450ca" /><stop offset=".86" stopColor="#0c2c98" /><stop offset="1" stopColor="#1a42b8" /></linearGradient>
        <linearGradient id="gd-staff"><stop stopColor="#7d5327" /><stop offset=".4" stopColor="#c99556" /><stop offset="1" stopColor="#5e3b18" /></linearGradient>
      </defs>
      <path d="M30 34 39 0 48 34 43 46H35Z" fill="url(#silver)" stroke="#5f6675" /><rect x="33" y="44" width="12" height="376" fill="url(#gd-staff)" /><rect x="30" y="44" width="18" height="12" rx="2" fill="url(#silver)" />
      <g stroke="#f1d675" strokeWidth="7" strokeLinejoin="round">
        <path d="M46 66C110 48 150 90 220 78S350 52 420 76L352 164 420 262C350 238 290 268 220 264S110 236 46 254Z" fill="url(#gd-cloth)" />
      </g>
      <path d="M110 58C132 62 150 78 176 80L176 262C150 258 132 246 110 243ZM262 68C284 62 300 60 322 60L322 246C300 250 284 256 262 262Z" fill="#fff" opacity=".07" />
      <g transform="translate(118 160) rotate(3)"><circle r="54" fill="#0b1c66" stroke="#fff" strokeWidth="4" /><path d="M0 -42 38 26H-38Z" fill="#fff" />
        <g fill="#ba0c2f" transform="translate(0 4) scale(.74)">{[0, 120, 240].map(a => <path key={a} transform={`rotate(${a})`} d="M0 0C-4 -10 -6.5 -30 -4.5 -46Q0 -52 4.5 -46C6.5 -30 4 -10 0 0Z" />)}<circle r="6" /></g></g>
      <g fill="#fff" fontFamily="Rajdhani, sans-serif" fontWeight="700" textAnchor="middle"><text x="266" y="156" fontSize="66">{wing}</text><text x="266" y="226" fontSize="78">{unit}</text></g>
    </svg>
  )
}
