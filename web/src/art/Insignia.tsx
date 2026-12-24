/*
 * Grade insignia. The artwork, where it came from and what it was checked
 * against are in ./insignia/README.md.
 */

const FILES = import.meta.glob<string>('./insignia/*.svg', { eager: true, query: '?url', import: 'default' })
const file = (name: string) => FILES[`./insignia/${name}.svg`]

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
  const words = gradeWords(grade)
  // No grade insignia is worn by a Cadet Airman Basic or a Senior Member without grade.
  const src = file(norm(grade).toLowerCase().replace('/', '-').replace(' ', '')) ?? file('sm')
  return <img className="insignia" src={src} alt={words} title={words} decoding="async" />
}
