/**
 * The ribbon rack, worked out from the whole member record.
 *
 * eServices holds only part of what a member has earned, so three things are
 * told apart: ribbons it lists, ribbons the rest of the record proves (an
 * encampment attended, a specialty rating, years of service), and ones worth
 * asking about. The senior and cadet charts differ, so what a former cadet
 * earned but no longer wears is kept to one side.
 *
 * Order and wear: CAPR 39-3 (28 Dec 2012) Attachment 2 with ICLs 18-02, 19-02
 * and 21-03; CAPR 39-1 chapter 11. Checked against McChord Composite
 * Squadron's Rack Builder, which lists the same ribbons on the same charts.
 */

import type { RackCheck, Ribbon, RibbonDevice, RibbonRack } from '../shared/recordContracts.js'
import { addCalendarMonths, calendarDaysBetween } from '../domain/dates.js'

/** Which chart of Attachment 2 lists it. */
type Chart = 'both' | 'cadet' | 'senior'

interface RibbonDef {
  id: string
  name: string
  chart: Chart
  /** Matches Training.TypeCrs. */
  row?: RegExp
  /** CadetAchvID whose approval earns it. */
  achv?: number
}

/** Highest first. */
export const RIBBONS: readonly RibbonDef[] = [
  { id: 'afoea', name: 'Air Force Organizational Excellence Award', chart: 'both', row: /^Air Force Organizational Excellence/i },
  { id: 'silver-valor', name: 'Silver Medal of Valor', chart: 'both', row: /^Silver Medal of Valor/i },
  { id: 'bronze-valor', name: 'Bronze Medal of Valor', chart: 'both', row: /^Bronze Medal of Valor/i },
  { id: 'dsm', name: 'Distinguished Service Medal', chart: 'both', row: /^Distinguished Service/i },
  { id: 'esa', name: 'Exceptional Service Award', chart: 'both', row: /^Exceptional Service/i },
  { id: 'msa', name: 'Meritorious Service Award', chart: 'both', row: /^Meritorious Service/i },
  { id: 'cca', name: "Commander's Commendation Award", chart: 'both', row: /^Commander.s Commendation/i },
  { id: 'achievement', name: 'CAP Achievement Award', chart: 'both', row: /^(CAP )?Achievement Award/i },
  { id: 'lifesaving', name: 'Lifesaving Award', chart: 'both', row: /Life ?saving/i },
  { id: 'ncuc', name: "National Commander's Unit Citation", chart: 'both', row: /^National Commander.s Unit Citation/i },
  { id: 'unit-citation', name: 'Unit Citation Award', chart: 'both', row: /^Unit Citation/i },
  { id: 'wilson', name: 'Gill Robb Wilson Award', chart: 'senior' },
  { id: 'garber', name: 'Paul E. Garber Award', chart: 'senior' },
  { id: 'loening', name: 'Grover Loening Aerospace Award', chart: 'senior' },
  // Level II's Davis Award comes with no ribbon (CAPR 39-3 15c).
  { id: 'leadership', name: 'Leadership Award', chart: 'senior' },
  { id: 'membership', name: 'Membership Award', chart: 'senior' },
  { id: 'crossfield', name: 'A. Scott Crossfield Award', chart: 'senior' },
  { id: 'yeager', name: 'Charles E. "Chuck" Yeager Award', chart: 'senior' },
  { id: 'spaatz', name: 'Gen Carl A. Spaatz Award', chart: 'both', achv: 21 },
  { id: 'eaker', name: 'Gen Ira C. Eaker Award', chart: 'both', achv: 20 },
  { id: 'earhart', name: 'Amelia Earhart Award', chart: 'both', achv: 14 },
  { id: 'mitchell', name: 'Billy Mitchell Award', chart: 'both', achv: 10 },
  { id: 'armstrong', name: 'Neil Armstrong Achievement', chart: 'both', achv: 9 },
  { id: 'goddard', name: 'Dr. Robert H. Goddard Achievement', chart: 'both', achv: 8 },
  { id: 'doolittle', name: 'Gen Jimmy Doolittle Achievement', chart: 'both', achv: 7 },
  { id: 'lindbergh', name: 'Achievement 5', chart: 'both', achv: 6 },
  { id: 'rickenbacker', name: 'Capt Eddie Rickenbacker Achievement', chart: 'both', achv: 5 },
  { id: 'wright', name: 'Wright Brothers Award', chart: 'both', achv: 4 },
  { id: 'feik', name: 'Col Mary Feik Achievement', chart: 'both', achv: 3 },
  { id: 'arnold', name: 'Gen Hap Arnold Achievement', chart: 'both', achv: 2 },
  { id: 'curry', name: 'Maj Gen John F. Curry Achievement', chart: 'both', achv: 1 },
  { id: 'afa', name: 'Air Force Association Award to Unit Cadet of the Year', chart: 'cadet', row: /^AFA Award/i },
  { id: 'afsa', name: 'Air Force Sergeants Association Award to Cadet NCO of the Year', chart: 'cadet', row: /^AFSA Award/i },
  { id: 'vfw-officer', name: 'VFW Outstanding Cadet Officer Award', chart: 'cadet', row: /^VFW.*Officer/i },
  { id: 'vfw-nco', name: 'VFW Outstanding Cadet NCO Award', chart: 'cadet', row: /^VFW.*NCO/i },
  { id: 'command-service', name: 'Command Service Ribbon', chart: 'senior', row: /^Command Service/i },
  { id: 'crisis', name: 'Crisis Service Ribbon', chart: 'both', row: /^Crisis Service/i },
  { id: 'red-service', name: 'Red Service Ribbon', chart: 'both', row: /^Red Service/i },
  { id: 'find', name: 'Search "Find" Ribbon', chart: 'both', row: /^Search .*Find/i },
  { id: 'sar', name: 'Air Search and Rescue Ribbon', chart: 'both', row: /^Air Search and Rescue/i },
  { id: 'counterdrug', name: 'Counterdrug Ribbon', chart: 'senior', row: /^Counterdrug Ribbon/i },
  { id: 'disaster', name: 'Disaster Relief Ribbon', chart: 'both', row: /^Disaster Relief/i },
  { id: 'homeland', name: 'Homeland Security Ribbon', chart: 'both', row: /^Homeland Security/i },
  { id: 'orientation-pilot', name: 'Cadet Orientation Pilot Ribbon', chart: 'senior', row: /^Cadet Orientation Pilot/i },
  { id: 'community', name: 'Community Service Ribbon', chart: 'both', row: /^Community Service/i },
  { id: 'iace', name: 'International Air Cadet Exchange Ribbon', chart: 'both', row: /^IACE Ribbon/i },
  { id: 'ncc', name: 'National Cadet Competition Ribbon', chart: 'both', row: /^National Cadet Competition/i },
  { id: 'color-guard', name: 'National Color Guard Competition Ribbon', chart: 'both', row: /^National Color Guard/i },
  { id: 'cac', name: 'Cadet Advisory Council Ribbon', chart: 'both', row: /^Cadet Advisory Council/i },
  { id: 'csa', name: 'Cadet Special Activity Ribbon', chart: 'both', row: /^Cadet Special Activit/i },
  { id: 'encampment', name: 'Encampment Ribbon', chart: 'both', row: /^Encampment Ribbon/i },
  { id: 'senior-recruiter', name: 'Senior Recruiter Ribbon', chart: 'senior', row: /^Senior Recruiter/i },
  { id: 'cadet-recruiter', name: 'Cadet Recruiter Ribbon', chart: 'cadet', row: /^Cadet Recruiter/i },
]

type Rating = 'NONE' | 'TECHNICIAN' | 'SENIOR' | 'MASTER'
type Echelon = 'squadron' | 'group' | 'wing' | 'region' | 'national'

export interface RibbonSources {
  isCadet: boolean
  /** Today, yyyy-mm-dd. */
  today: string
  /** Member.Joined. It restarts when a cadet becomes a senior member. */
  joined: string | null
  training: readonly { type: string; completed: string | null }[]
  seniorAwards: readonly { award: string; completed: string | null }[]
  /** Approved CadetAchvIDs, for cadets and for seniors who were cadets. */
  achievements: readonly { id: number; approved: string | null; honor?: boolean }[]
  activities: readonly { type: string; completed: string | null }[]
  tracks: readonly { name: string; rating: Rating; since: string | null }[]
  /** Duty positions held now. */
  duties: readonly string[]
  /** Completed education and training levels. */
  levels: readonly { id: 'L1' | 'L3' | 'L4' | 'L5'; completed: string | null }[]
  /** A command held now. */
  command: { echelon: Echelon; since: string | null } | null
  /** A Cadet Advisory Council seat held now, as a cadet. */
  council: Echelon | null
}

/**
 * Activity codes CAPWATCH uses for National Cadet Special Activities and
 * National Flight Academies (CAPR 39-3 20d; CAPR 60-1 8.5; CAP's 2026 list).
 */
const SPECIAL_ACTIVITY =
  /^(COS|NESA|NFA\w*|NBB|HGA|Hawk|PJOC|AFPJOC|SUPTCFC|AFSUPTFC|SUPT-Hel|AFSPCFC|E-Tech|E-Tech Rob|ATA|AMMA|CLA|NCLS|AFCEA|SpaceOps|StellarX|SRS|STEM-OH|MKSABA|MOTS|CFC|NCA|NCSA|Cyber|Cyber AC|Cyberspace Advanced|Cyberspace Foundations)( Staff)?$/i
/** Region-run or older programs that count only if National accredited them that year. */
const MAYBE_SPECIAL = /^(Cybersecurity|JFA|MARCFA|HMRS|MAR HGA|NCOLS|NFA - )/i

const ROWS_COUNT_HOURS = new Set(['find', 'sar', 'counterdrug', 'disaster', 'homeland', 'orientation-pilot', 'community', 'senior-recruiter', 'cadet-recruiter'])

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const at = (iso: string) => new Date(`${iso}T00:00:00Z`)
const gap = (a: string, b: string) => Math.abs(calendarDaysBetween(at(a), at(b)))

/** Bronze clasps for each award after the first; a silver one replaces five (CAPR 39-3 6b). */
function clasps(times: number): RibbonDevice[] {
  const extra = Math.max(0, times - 1)
  return [...Array<RibbonDevice>(Math.floor(extra / 5)).fill('silver-clasp'), ...Array<RibbonDevice>(extra % 5).fill('bronze-clasp')]
}
/** No more than four devices fit on one ribbon (CAPR 39-3 6b). */
const four = (d: RibbonDevice[]) => d.slice(0, 4)

/** Entries within `days` of each other are one event entered twice. */
function events(dates: readonly string[], days: number): string[] {
  const out: string[] = []
  for (const d of [...dates].sort()) if (out.length === 0 || gap(out[out.length - 1]!, d) > days) out.push(d)
  return out
}

/** Attended events, with the matching ribbon entries folded in rather than counted again. */
function attended(activities: readonly string[], rows: readonly string[]): string[] {
  const done = events(activities, 14)
  const extra = events(rows, 14).filter(r => !done.some(d => gap(d, r) <= 30))
  return [...done, ...extra].sort()
}

/**
 * Years of membership the record can prove. Joined restarts when a cadet
 * becomes a senior, so earlier dated entries count too, as long as they sit
 * close enough together to show unbroken membership.
 */
export function yearsOfService(joined: string | null, evidence: readonly string[], today: string): number {
  if (joined === null) return 0
  const earlier = [...new Set(evidence)].filter(d => d >= '1941-12-01' && d < joined).sort()
  let days = 0
  const all = [...earlier, joined]
  for (let i = 1; i < all.length; i++) { const g = gap(all[i - 1]!, all[i]!); if (g <= 730) days += g }
  const start = new Date(at(joined).getTime() - days * 86_400_000)
  let years = 0
  while (addCalendarMonths(start, (years + 1) * 12).getTime() <= at(today).getTime()) years++
  return years
}

export function buildRack(src: RibbonSources): RibbonRack {
  const worn: Ribbon[] = [], asCadet: Ribbon[] = [], check: RackCheck[] = []
  const rowsOf = (re: RegExp) => src.training.filter(t => re.test(t.type))
  const award = (name: string) => src.seniorAwards.find(a => a.award.toUpperCase() === name)
  const acts = (re: RegExp) => src.activities.filter(a => re.test(a.type) && a.completed !== null).map(a => a.completed!)
  const top = src.achievements.length > 0 ? Math.max(...src.achievements.map(a => a.id)) : 0
  const officerSchool = src.activities.some(a => a.type === 'COS')
  const maxYears = (since: string | null) => since !== null && addCalendarMonths(at(since), 12).getTime() <= at(src.today).getTime()

  /** Schools for the Garber and Wilson stars: the best goes on the higher ribbon (CAPR 39-3 15e, 15f). */
  const schools = ([[/^AWC$|Air War College/i, 'gold-star'], [/^ACSC$|Air Command and Staff/i, 'silver-star'], [/^SOS$|Squadron Officer School/i, 'bronze-star']] as const)
    .filter(([re]) => src.training.some(t => re.test(t.type))).map(([, star]) => star as RibbonDevice)

  for (const def of RIBBONS) {
    const make = (r: Partial<Ribbon> & { dates?: (string | null)[] }): Ribbon => {
      const dates = (r.dates ?? []).filter((d): d is string => d !== null).sort()
      return { id: def.id, name: def.name, count: r.count ?? 1, first: dates[0] ?? null, last: dates[dates.length - 1] ?? null, devices: four(r.devices ?? []), basis: r.basis ?? 'record', why: r.why ?? null }
    }
    const rows = def.row ? rowsOf(def.row) : []
    const rowDates = rows.map(t => t.completed)
    let got: Ribbon | null = null

    if (def.achv !== undefined) {
      const a = src.achievements.find(x => x.id === def.achv)
      // A senior wears only the highest cadet award (CAPR 39-3 Attachment 2).
      if (a && (src.isCadet || def.achv === top)) {
        // Cadet Officer School's star rides the Mitchell, and for a senior the highest award (CAPR 39-3 14j).
        const school = officerSchool && (src.isCadet ? def.achv === 10 : def.achv >= 10)
        got = make({ dates: [a.approved], devices: school || a.honor === true ? ['silver-star'] : [], why: school ? 'Silver star for Cadet Officer School' : a.honor === true ? 'Silver star for honor credit' : !src.isCadet ? 'Highest cadet award earned' : null })
      }
    } else switch (def.id) {
      case 'wilson': case 'garber': case 'loening': case 'membership': {
        const [name, level, word] = { wilson: ['WILSON', 'L5', 'Level 5'], garber: ['GARBER', 'L4', 'Level 4'], loening: ['LOENING', 'L3', 'Level 3'], membership: ['MBRRBN', 'L1', 'Level 1'] }[def.id] as [string, 'L1' | 'L3' | 'L4' | 'L5', string]
        const a = award(name), l = src.levels.find(x => x.id === level)
        if (!a && !l) break
        const hasWilson = award('WILSON') !== undefined || src.levels.some(x => x.id === 'L5')
        const star = def.id === 'wilson' ? schools[0] : def.id === 'garber' ? schools[hasWilson ? 1 : 0] : undefined
        got = make({ dates: [a?.completed ?? l?.completed ?? null], basis: a ? 'record' : 'rules', devices: star ? [star] : [], why: `${word} complete` })
        break
      }
      case 'leadership': {
        const rated = src.tracks.filter(t => t.rating !== 'NONE')
        if (rated.length === 0) break
        const m = rated.filter(t => t.rating === 'MASTER').length, s = rated.filter(t => t.rating === 'SENIOR').length
        // Silver for a Master rating, bronze for a Senior, three stars at most (CAPR 39-3 15b; CAPR 40-1 7.3, 8.3, 9.3).
        const devices = [...Array<RibbonDevice>(m).fill('silver-star'), ...Array<RibbonDevice>(s).fill('bronze-star')].slice(0, 3)
        const [first, ...rest] = ([['Master', m], ['Senior', s], ['Technician', m + s > 0 ? 0 : rated.length]] as const).filter(([, n]) => n > 0)
        got = make({ dates: rated.map(x => x.since), basis: 'rules', devices, why: [`${first![0]} in ${plural(first![1], 'specialty', 'specialties')}`, ...rest.map(([w, n]) => `${w} in ${n}`)].join(', ') })
        break
      }
      case 'crossfield': {
        const a = award('CROSSFIELD'), ae = src.tracks.find(t => t.rating === 'MASTER' && /aerospace/i.test(t.name))
        if (a) got = make({ dates: [a.completed] })
        else if (ae && src.duties.some(d => /aerospace education/i.test(d))) got = make({ dates: [ae.since], basis: 'rules', why: 'Master rating in Aerospace Education, and serving as an AEO' })
        else if (ae) check.push({ id: def.id, name: def.name, why: 'A Master rating in Aerospace Education earns it for anyone who has served as an aerospace education officer.' })
        break
      }
      case 'yeager': {
        const a = award('YEAGER'), t = src.training.find(x => /^AEPSM|Yeager/i.test(x.type))
        if (a || t) got = make({ dates: [a?.completed ?? t?.completed ?? null], basis: a ? 'record' : 'rules', why: a ? null : 'Yeager test passed' })
        break
      }
      case 'command-service': {
        const year = src.command !== null && maxYears(src.command.since)
        if (rows.length === 0 && !year) break
        // One star for the highest level held a year; a squadron's ribbon is plain (CAPR 39-3 21a).
        const star = year ? ({ squadron: undefined, group: 'bronze-star', wing: 'silver-star', region: 'gold-star', national: 'gold-star' } as const)[src.command!.echelon] : undefined
        got = make({ dates: rows.length > 0 ? rowDates : [src.command!.since], basis: rows.length > 0 ? 'record' : 'rules', devices: star ? [star] : [], why: year ? `A year or more in ${src.command!.echelon} command` : null })
        break
      }
      case 'red-service': {
        const dated = [...src.achievements.map(a => a.approved), ...src.activities.map(a => a.completed), ...src.training.map(t => t.completed)].filter((d): d is string => d !== null)
        const proven = yearsOfService(src.joined, dated, src.today)
        // Each entry is the ribbon or its next step: 2, 5, 10, 15, 20 years (CAPR 39-3 21b).
        const listed = rows.length === 0 ? 0 : [2, 5][rows.length - 1] ?? (rows.length - 1) * 5
        const years = Math.max(proven, listed)
        if (years < 2) break
        const step = years < 5 ? 2 : Math.floor(years / 5) * 5
        const fromCadet = !src.isCadet && src.achievements.length > 0 && proven > listed
        got = make({ dates: rowDates, count: step === 2 ? 1 : step / 5 + 1, basis: listed >= step ? 'record' : 'rules', devices: step >= 20 ? [`${step}` as RibbonDevice] : Array<RibbonDevice>(step === 2 ? 0 : step / 5).fill('bronze-clasp'), why: `At least ${years} years of service${fromCadet ? ', cadet time included' : ''}` })
        break
      }
      case 'encampment': {
        const when = attended(acts(/^ENCAMP$/), rowDates.filter((d): d is string => d !== null))
        if (when.length > 0) got = make({ dates: when, count: when.length, basis: rows.length >= when.length ? 'record' : 'rules', devices: clasps(when.length), why: `${plural(when.length, 'encampment')} on record` })
        else if (rows.length > 0) got = make({})
        break
      }
      case 'csa': {
        const when = attended(acts(SPECIAL_ACTIVITY), rowDates.filter((d): d is string => d !== null))
        // Later activities add bronze stars here, not clasps (CAPR 39-3 20d).
        if (when.length > 0) got = make({ dates: when, count: when.length, basis: rows.length >= when.length ? 'record' : 'rules', devices: Array<RibbonDevice>(when.length - 1).fill('bronze-star'), why: `${plural(when.length, 'national activity', 'national activities')} on record` })
        else if (rows.length > 0) got = make({})
        const maybe = events(acts(MAYBE_SPECIAL), 3)
        if (maybe.length > 0) check.push({ id: def.id, name: def.name, why: `${plural(maybe.length, 'more activity', 'more activities')} on record might count. It depends on whether National accredited the activity that year.` })
        break
      }
      case 'cca': {
        if (rows.length === 0) break
        const n = new Set(rows.map(t => `${t.type}|${t.completed}`)).size
        // One star of each kind, ahead of the clasps (CAPR 39-3 8f).
        const stars = [rows.some(t => /\(National\)/i.test(t.type)) && 'silver-star', rows.some(t => /\(Region\)/i.test(t.type)) && 'bronze-star'].filter((x): x is 'silver-star' | 'bronze-star' => x !== false)
        got = make({ dates: rowDates, count: n, devices: [...stars, ...clasps(n)], why: stars.length > 0 ? `Star for ${stars.map(s => (s === 'silver-star' ? 'National' : 'region')).join(' and ')} approval` : null })
        break
      }
      default: {
        if (rows.length === 0) break
        const n = ROWS_COUNT_HOURS.has(def.id) ? rows.length : new Set(rows.map(t => `${t.type}|${t.completed}`)).size
        // These carry stars for the level reached, which eServices doesn't say, so no device is guessed.
        const noDevice = ['ncc', 'color-guard', 'cac', 'iace', 'crisis', 'afoea', 'afa', 'afsa', 'vfw-officer', 'vfw-nco'].includes(def.id)
        got = make({ dates: rowDates, count: noDevice ? 1 : n, devices: noDevice ? [] : clasps(n) })
      }
    }
    if (got === null) continue
    if (def.chart === 'cadet' && !src.isCadet) asCadet.push({ ...got, why: def.id === 'cadet-recruiter' ? 'Cadets’ version. Those recruits count toward the Senior Recruiter Ribbon' : 'Listed for cadets only' })
    else if (def.chart !== 'senior' || !src.isCadet) worn.push(got)
  }

  const has = (id: string) => worn.some(r => r.id === id)
  const nameOf = (id: string) => RIBBONS.find(r => r.id === id)!.name
  if (!has('iace') && acts(/^IACE/).length > 0) check.push({ id: 'iace', name: nameOf('iace'), why: 'The exchange is on record. The ribbon is for those who traveled outside the continental United States.' })
  if (!has('ncc') && !has('color-guard') && acts(/^NCC/).length > 0) check.push({ id: 'ncc', name: nameOf('ncc'), why: 'The national competition is on record. Team members and their named escorts earn this or the Color Guard ribbon.' })
  if (src.isCadet && src.council !== null && !has('cac')) check.push({ id: 'cac', name: nameOf('cac'), why: `Worn once the current term ends${{ squadron: '', group: '', wing: ', with a bronze star for the wing council', region: ', with a silver star for the region council', national: ', with a gold star for the national council' }[src.council]}.` })

  return { worn, asCadet, check, earlierCadet: src.isCadet ? 0 : src.achievements.filter(a => a.id !== top).length }
}
