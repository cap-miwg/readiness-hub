/**
 * Ribbons on record, in order of precedence.
 *
 * Order: CAPR 39-3 (28 Dec 2012) Attachment 2 as amended by ICL 21-03
 * (1 Dec 2021) for seniors; the cadet order follows the Cadet Guide ribbon
 * chart. Sources of record in CAPWATCH: SeniorAwards (level awards), Training
 * (TypeCrs rows that name a ribbon or award), CadetAwards and CadetAchvAprs.
 * CAPWATCH does not carry every decoration, so this is "on record", never
 * "authorized for wear".
 */

import type { RibbonOnRecord } from '../shared/recordContracts.js'

interface RibbonDef {
  id: string
  name: string
  /** Matches Training.TypeCrs. */
  training?: RegExp
  /** Matches SeniorAwards.Award. */
  senior?: string
  /** CadetAchvID whose approval earns it. */
  achv?: number
  /** Earned with the first specialty track rating. */
  rating?: boolean
}

/** Highest first. */
export const RIBBONS: readonly RibbonDef[] = [
  { id: 'afoea', name: 'Air Force Organizational Excellence Award', training: /^Air Force Organizational Excellence/i },
  { id: 'silver-valor', name: 'Silver Medal of Valor', training: /^Silver Medal of Valor/i },
  { id: 'bronze-valor', name: 'Bronze Medal of Valor', training: /^Bronze Medal of Valor/i },
  { id: 'dsm', name: 'Distinguished Service Medal', training: /^Distinguished Service/i },
  { id: 'esa', name: 'Exceptional Service Award', training: /^Exceptional Service/i },
  { id: 'msa', name: 'Meritorious Service Award', training: /^Meritorious Service/i },
  { id: 'cca', name: "Commander's Commendation Award", training: /^Commander.s Commendation/i },
  { id: 'achievement', name: 'CAP Achievement Award', training: /^(CAP )?Achievement Award/i },
  { id: 'lifesaving', name: 'Lifesaving Award', training: /Life ?saving/i },
  { id: 'ncuc', name: "National Commander's Unit Citation", training: /^National Commander.s Unit Citation/i },
  { id: 'unit-citation', name: 'Unit Citation Award', training: /^Unit Citation/i },
  { id: 'wilson', name: 'Gill Robb Wilson Award', senior: 'WILSON' },
  { id: 'garber', name: 'Paul E. Garber Award', senior: 'GARBER' },
  { id: 'loening', name: 'Grover Loening Aerospace Award', senior: 'LOENING' },
  // Level II's Davis Award is a certificate with no ribbon. The Leadership
  // Award ribbon comes with a Technician rating (CAPR 40-1 7.3, 8.3, 9.3).
  { id: 'leadership', name: 'Leadership Award', rating: true },
  { id: 'membership', name: 'Membership Award', senior: 'MBRRBN' },
  { id: 'crossfield', name: 'A. Scott Crossfield Award', senior: 'CROSSFIELD' },
  { id: 'yeager', name: 'Charles E. "Chuck" Yeager Award', senior: 'YEAGER' },
  { id: 'spaatz', name: 'Gen Carl A. Spaatz Award', achv: 21 },
  { id: 'eaker', name: 'Gen Ira C. Eaker Award', achv: 20 },
  { id: 'earhart', name: 'Amelia Earhart Award', achv: 14 },
  { id: 'mitchell', name: 'Billy Mitchell Award', achv: 10 },
  { id: 'armstrong', name: 'Neil Armstrong Achievement', achv: 9 },
  { id: 'goddard', name: 'Dr. Robert H. Goddard Achievement', achv: 8 },
  { id: 'doolittle', name: 'Gen Jimmy Doolittle Achievement', achv: 7 },
  { id: 'lindbergh', name: 'Achievement 5', achv: 6 },
  { id: 'rickenbacker', name: 'Capt Eddie Rickenbacker Achievement', achv: 5 },
  { id: 'wright', name: 'Wright Brothers Award', achv: 4 },
  { id: 'feik', name: 'Col Mary Feik Achievement', achv: 3 },
  { id: 'arnold', name: 'Gen Hap Arnold Achievement', achv: 2 },
  { id: 'curry', name: 'Maj Gen John F. Curry Achievement', achv: 1 },
  { id: 'afa', name: 'Air Force Association Award to Unit Cadet of the Year', training: /^AFA Award/i },
  { id: 'afsa', name: "Air Force Sergeants Association Award to Cadet NCO of the Year", training: /^AFSA Award/i },
  { id: 'vfw-officer', name: 'VFW Outstanding Cadet Officer Award', training: /^VFW.*Officer/i },
  { id: 'vfw-nco', name: 'VFW Outstanding Cadet NCO Award', training: /^VFW.*NCO/i },
  { id: 'command-service', name: 'Command Service Ribbon', training: /^Command Service/i },
  { id: 'crisis', name: 'Crisis Service Ribbon', training: /^Crisis Service/i },
  { id: 'red-service', name: 'Red Service Ribbon', training: /^Red Service/i },
  { id: 'find', name: 'Search "Find" Ribbon', training: /^Search .*Find/i },
  { id: 'sar', name: 'Air Search and Rescue Ribbon', training: /^Air Search and Rescue/i },
  { id: 'counterdrug', name: 'Counterdrug Ribbon', training: /^Counterdrug Ribbon/i },
  { id: 'disaster', name: 'Disaster Relief Ribbon', training: /^Disaster Relief/i },
  { id: 'homeland', name: 'Homeland Security Ribbon', training: /^Homeland Security/i },
  { id: 'orientation-pilot', name: 'Cadet Orientation Pilot Ribbon', training: /^Cadet Orientation Pilot/i },
  { id: 'community', name: 'Community Service Ribbon', training: /^Community Service/i },
  { id: 'iace', name: 'International Air Cadet Exchange Ribbon', training: /^IACE Ribbon/i },
  { id: 'ncc', name: 'National Cadet Competition Ribbon', training: /^National Cadet Competition/i },
  { id: 'color-guard', name: 'National Color Guard Competition Ribbon', training: /^National Color Guard/i },
  { id: 'cac', name: 'Cadet Advisory Council Ribbon', training: /^Cadet Advisory Council/i },
  { id: 'csa', name: 'Cadet Special Activity Ribbon', training: /^Cadet Special Activit/i },
  { id: 'encampment', name: 'Encampment Ribbon', training: /^Encampment Ribbon/i },
  { id: 'senior-recruiter', name: 'Senior Recruiter Ribbon', training: /^Senior Recruiter/i },
  { id: 'cadet-recruiter', name: 'Cadet Recruiter Ribbon', training: /^Cadet Recruiter/i },
]

export interface RibbonSources {
  isCadet: boolean
  training: readonly { type: string; completed: string | null }[]
  seniorAwards: readonly { award: string; completed: string | null }[]
  /** Approved CadetAchvIDs with approval dates. */
  achievements: readonly { id: number; approved: string | null }[]
  /** Highest specialty rating: bronze star at Senior, silver at Master. */
  rating: 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER'
  ratingSince: string | null
}

const min = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a < b ? a : b)
const max = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a > b ? a : b)

export function ribbonsOnRecord(src: RibbonSources): RibbonOnRecord[] {
  const out: RibbonOnRecord[] = []
  let cadetAwardShown = false
  for (const def of RIBBONS) {
    const dates: (string | null)[] = []
    if (def.training) for (const t of src.training) if (def.training.test(t.type)) dates.push(t.completed)
    if (def.senior) {
      const s = src.seniorAwards.find(a => a.award.toUpperCase() === def.senior)
      if (s) dates.push(s.completed)
    }
    if (def.achv !== undefined) {
      const a = src.achievements.find(x => x.id === def.achv)
      // A senior wears only the highest cadet award (CAPR 39-3 Attachment 2).
      if (a && (src.isCadet || !cadetAwardShown)) {
        dates.push(a.approved)
        cadetAwardShown = true
      }
    }
    if (def.rating && src.rating !== 'NONE') dates.push(src.ratingSince)
    if (dates.length === 0) continue
    out.push({
      id: def.id,
      name: def.name,
      count: dates.length,
      first: dates.reduce(min, null),
      last: dates.reduce(max, null),
      star: def.rating ? (src.rating === 'MASTER' ? 'silver' : src.rating === 'SENIOR' ? 'bronze' : null) : null,
    })
  }
  return out
}
