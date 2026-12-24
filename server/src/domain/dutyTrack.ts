/**
 * Which specialty track goes with a duty title. The one matcher for the member
 * profile, the discrepancies report and the stored functional area.
 *
 * Enrolling is advice: members "should enroll in the specialty track for each"
 * duty (CAPR 40-1 7.1.3), so callers word a mismatch as a suggestion.
 */

import { DUTY_TO_TRACK_MAP } from './constants/seniorConstants.js'
import { COMMAND_TRACK_MIN_LEVEL, DUTY_TRACK_ADDITIONS } from './constants/ruleOverrides.js'

/** "Recruiting & Retention Officer" and "RECRUITING AND RETENTION" are the same thing. */
export function normalizeTitle(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/\(NCO\)/g, ' ')
    .replace(/[^A-Z0-9/]+/g, ' ')
    .trim()
    .replace(/ (OFFICER|NCO)$/, '')
}

/** Names the same track goes by in CAPR 40-1, the track guides and CAPWATCH. */
const TRACK_ALIASES: Readonly<Record<string, string>> = {
  'AEROSPACE EDUCATION': 'AEROSPACE',
  'EDUCATION AND TRAINING': 'PROFESSIONAL DEVELOPMENT',
  'STANDARDIZATION AND EVALUATION': 'STANDARDS AND EVALUATIONS',
  'STANDARDIZATION/EVALUATION': 'STANDARDS AND EVALUATIONS',
}

function trackKey(raw: string): string {
  const key = normalizeTitle(raw)
  return TRACK_ALIASES[key] ?? key
}

export function isSameTrack(a: string, b: string): boolean {
  return trackKey(a) === trackKey(b)
}

const TRACKS_BY_DUTY: ReadonlyMap<string, readonly string[]> = new Map(
  [
    ...Object.entries(DUTY_TO_TRACK_MAP).map(([duty, track]) => [duty, [track]] as const),
    ...Object.entries(DUTY_TRACK_ADDITIONS),
  ].map(([duty, tracks]) => [normalizeTitle(duty), tracks] as const),
)

/** Tracks that fit a duty, the usual one first; empty when no track goes with it. */
export function tracksForDuty(duty: string): readonly string[] {
  const title = normalizeTitle(duty)
  return (
    TRACKS_BY_DUTY.get(title) ??
    // "Wing Director of Retention", "Group Retention Officer".
    TRACKS_BY_DUTY.get(title.replace(/^(REGION|WING|GROUP|SQUADRON|FLIGHT) /, '')) ??
    []
  )
}

/** The usual track for a duty, or null. */
export function trackForDuty(duty: string): string | null {
  return tracksForDuty(duty)[0] ?? null
}

/** Some duty leads to this track, so holding none of them says something. */
export function trackHasDuties(track: string): boolean {
  for (const tracks of TRACKS_BY_DUTY.values()) if (tracks.some(t => isSameTrack(t, track))) return true
  return false
}

/**
 * The track to suggest to a member for a duty: null when they are enrolled in
 * one that fits, when none fits, or when they cannot enroll yet. The Command
 * track needs Level III first (CAPP 40-35).
 */
export function missingTrackFor(
  duty: string,
  enrolledTracks: readonly string[],
  currentLevel: number,
): string | null {
  const fits = tracksForDuty(duty)
  const usual = fits[0]
  if (usual === undefined) return null
  if (fits.some(f => enrolledTracks.some(t => isSameTrack(t, f)))) return null
  if (usual === 'COMMAND' && currentLevel < COMMAND_TRACK_MIN_LEVEL) return null
  return usual
}
