/** A CAP Cessna 182 in corporate livery: white over blue with a red line. */
export function Aircraft(props: { x: number; y: number; width: number; angle: number }) {
  const s = props.width / 260
  return (
    <g transform={`translate(${props.x} ${props.y}) rotate(${props.angle}) scale(${s}) translate(-128 -62)`} aria-hidden>
      {/* far wing and gear */}
      <path d="M118 28 176 20 180 25 128 34Z" fill="#a9b8d2" />
      <path d="M150 80 158 104" stroke="#8fa0bd" strokeWidth="4" />
      <ellipse cx="160" cy="108" rx="10" ry="7" fill="#8fa0bd" />
      {/* tail */}
      <path d="M8 18 28 15 50 50 24 58Z" fill="#fff" />
      <path d="M8 18 28 15 38 31 15 36Z" fill="#001871" /><path d="M15 36 38 31 41 36 17 41Z" fill="#ba0c2f" />
      {/* fuselage */}
      <path d="M12 52C44 46 76 42 98 38L118 28H158L182 48C206 50 226 54 234 62 236 70 230 78 214 80 190 86 150 88 124 84 88 78 44 66 12 60Z" fill="#fdfefe" />
      <path d="M12 56C60 62 110 72 160 72 196 72 222 68 236 66 235 74 228 78 214 80 190 86 150 88 124 84 88 78 44 66 12 60Z" fill="#001871" />
      <path d="M12 54C60 58 112 67 160 67 196 67 222 65 235 63L236 66C222 68 196 72 160 72 110 72 60 62 12 56Z" fill="#ba0c2f" />
      <path d="M12 60C44 66 88 78 124 84 150 88 190 86 214 80L206 84C182 91 146 91 122 87 90 82 44 70 12 60Z" fill="#000d40" opacity=".55" />
      {/* windows */}
      <path d="M160 32 178 48H156V32Z" fill="#16264f" /><path d="M130 33H151V50H124Z" fill="#16264f" /><path d="M104 41 125 33 119 50 100 50Z" fill="#16264f" />
      <path d="M161 34 174 47H169L159 36Z" fill="#7fb0e6" opacity=".7" /><path d="M134 35H140L133 48H128Z" fill="#7fb0e6" opacity=".55" />
      {/* stabilizer, near wing, strut */}
      <path d="M4 48 46 47 52 53 8 55Z" fill="#dfe7f3" /><path d="M4 48 46 47 48 49 5 50.500Z" fill="#fff" />
      <path d="M126 76 112 32" stroke="#e9eef7" strokeWidth="3.500" />
      <path d="M66 33C70 25 90 22 160 22 168 22 172 26 170 30 150 35 100 37 66 33Z" fill="#fff" /><path d="M66 33C100 37 150 35 170 30L169 32C150 38 98 40 66 33Z" fill="#8699ba" />
      <path d="M66 33C68 28 74 25.500 84 24.300L82 34.600Z" fill="#ba0c2f" />
      {/* near gear, nose gear */}
      <path d="M132 84 124 108" stroke="#dfe6f2" strokeWidth="4.500" /><path d="M206 82 210 104" stroke="#dfe6f2" strokeWidth="4" />
      <path d="M108 110C110 101 136 101 140 111 134 116 114 116 108 110Z" fill="#fff" /><circle cx="124" cy="113" r="6" fill="#1b2134" />
      <path d="M198 106C200 98 218 98 222 107 216 112 204 112 198 106Z" fill="#fff" /><circle cx="210" cy="109" r="5.500" fill="#1b2134" />
      {/* spinner and prop */}
      <path d="M233 57Q246 60 247 65 246 70 234 73Z" fill="#ba0c2f" /><ellipse cx="243" cy="65" rx="3" ry="33" fill="#fff" opacity=".5" />
    </g>
  )
}
