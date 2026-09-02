import { Camera, Plane, Radio, Shield, Users, type LucideIcon } from 'lucide-react'
import type { EsAnalysis } from './useOverviewData'
import { plural, type StripFigure } from './overviewShared'

export type Teams = EsAnalysis['teams']
export type FieldOps = Teams['fieldOps']
export type Aircrew = Teams['aircrew']
export type Suas = Teams['suas']
export type MissionBase = Teams['missionBase']
export type Command = Teams['command']
export type TeamColor = FieldOps['color']
export type ReadinessRating = EsAnalysis['readinessRating']
export type ExpiringQual = EsAnalysis['qualifications']['expiringWithin90Days'][number]
export type QualifiedMember = FieldOps['qualifiedMembers'][number]

/**
 * Readiness bands 80/65/50 (v1 ServicesESUnitAnalysisService.html:831-893).
 * Quiet Authority renders bands as words, never as colored badges: category
 * is never a color, and the only chromatic marks are labeled verdicts.
 */
export const ratingLabel: Record<ReadinessRating, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  'needs-attention': 'Needs attention',
}

/**
 * How the composite is built, stated identically wherever the score is shown:
 * the section lead and the deep dive's Overview are the same number and must
 * carry the same explanation.
 */
export const esScoreMethod =
  'Weighted composite of the five component scores below, each already on a 0 to 100 scale: teams 35, qualification health 25, evaluators 15, resilience 15, pipeline 10. Bands: 80 and above excellent, 65 good, 50 fair. Weights and bands are engineering judgment carried over from v1, not a CAP publication.'

/**
 * The five readiness components: one label, one weight explanation, one shape.
 * Defined here so the section and the drill-down never name the same score two
 * ways, and so the drill-down keeps the meter and the weight tooltip instead of
 * restating bare numerals.
 */
export function esComponentFigures(c: EsAnalysis['readinessComponents']): StripFigure[] {
  const figure = (label: string, raw: number, info: string): StripFigure => {
    const value = Math.round(raw)
    return { label, value, outOf: 100, meter: value, info }
  }
  return [
    figure(
      'Teams',
      c.teamScore,
      'Weighted capability of the five ES teams (field ops, aircrew, sUAS, mission base, command). Worth 35 of the 100 overall readiness points, the largest single input.',
    ),
    figure(
      'Quals',
      c.qualScore,
      'Share of operational qualification records that are active rather than expired. Worth 25 of the 100 overall readiness points.',
    ),
    figure(
      'Evaluators',
      c.evaluatorScore,
      "Percent of the unit's active qualifications that at least one potential evaluator can sign off. Worth 15 of the 100 overall readiness points.",
    ),
    figure(
      'Resilience',
      c.riskScore,
      '100 minus 25 for each single point of failure (a position held by exactly one qualified member). Higher is better. Worth 15 of the 100 overall readiness points.',
    ),
    figure(
      'Pipeline',
      c.pipelineScore,
      'Credit for members training toward ES qualifications: 30 with none, then 50 plus 10 per trainee, capped at 100. Worth 10 of the 100 overall readiness points.',
    ),
  ]
}

export interface EsTeamRow {
  key: 'fieldOps' | 'aircrew' | 'suas' | 'missionBase' | 'command'
  name: string
  /** Icon name from the ES payload; the renderer maps it to a glyph. */
  icon: string
  /** The capability sentence, identical on every surface. */
  detail: string
  gaps: readonly string[]
  fieldable: boolean
}

/** One model for the team ledger, so a team never reads two ways. */
export function esTeamRows(es: EsAnalysis): EsTeamRow[] {
  const { fieldOps, aircrew, suas, missionBase, command } = es.teams
  const gtm =
    fieldOps.positionCounts.GTM1 + fieldOps.positionCounts.GTM2 + fieldOps.positionCounts.GTM3
  return [
    {
      key: 'fieldOps',
      name: fieldOps.name,
      icon: fieldOps.icon,
      detail: `${fieldOps.groundTeamsFieldable} ground, ${fieldOps.udfTeamsFieldable} UDF ${plural(fieldOps.udfTeamsFieldable, 'team')} fieldable (${fieldOps.positionCounts.GTL} GTL, ${gtm} GTM, ${fieldOps.positionCounts.UDF} UDF)`,
      gaps: fieldOps.gaps,
      fieldable: fieldOps.canField,
    },
    {
      key: 'aircrew',
      name: aircrew.name,
      icon: aircrew.icon,
      detail: `${aircrew.teamsFieldable} ${plural(aircrew.teamsFieldable, 'aircrew')} fieldable`,
      gaps: aircrew.gaps,
      fieldable: aircrew.canField,
    },
    {
      key: 'suas',
      name: suas.name,
      icon: suas.icon,
      detail: `${suas.teamsFieldable} ${plural(suas.teamsFieldable, 'team')} fieldable`,
      gaps: suas.gaps,
      fieldable: suas.canField,
    },
    {
      key: 'missionBase',
      name: missionBase.name,
      icon: missionBase.icon,
      detail: `${missionBase.qualifiedCount} qualified, ${missionBase.positionsCovered} of ${missionBase.totalPositionTypes} position types covered`,
      gaps: missionBase.gaps,
      fieldable: missionBase.qualifiedCount > 0,
    },
    {
      key: 'command',
      name: command.name,
      icon: command.icon,
      detail: `${command.qualifiedCount} qualified, ${command.positionsCovered} of ${command.totalPositionTypes} position types covered`,
      gaps: command.gaps,
      fieldable: command.qualifiedCount > 0,
    },
  ]
}

/** Icon names carried in the ES payload (domain/constants esConstants). */
export const teamIcon: Record<string, LucideIcon> = {
  Users,
  Plane,
  Camera,
  Radio,
  Shield,
}

export function iconFor(name: string): LucideIcon {
  return teamIcon[name] ?? Users
}

export interface RosterMember {
  capid: number
  name: string
  rank: string
  positions: string[]
  isEvaluator: boolean
  canEvaluate: Set<string>
}

/** One row per member across all five teams, with evaluator overlay. */
export function mergeRoster(es: EsAnalysis): RosterMember[] {
  const evaluatorByCapid = new Map<number, Set<string>>()
  for (const ev of es.evaluators.available) {
    evaluatorByCapid.set(ev.capid, new Set(ev.canEvaluate.map(q => q.name.toUpperCase())))
  }
  const byCapid = new Map<number, RosterMember>()
  const teams = [es.teams.fieldOps, es.teams.aircrew, es.teams.suas, es.teams.missionBase, es.teams.command]
  for (const team of teams) {
    for (const m of team.qualifiedMembers) {
      const existing = byCapid.get(m.capid)
      if (existing === undefined) {
        byCapid.set(m.capid, {
          capid: m.capid,
          name: m.name,
          rank: m.rank,
          positions: [...m.positions],
          isEvaluator: evaluatorByCapid.has(m.capid),
          canEvaluate: evaluatorByCapid.get(m.capid) ?? new Set(),
        })
      } else {
        for (const pos of m.positions) {
          if (!existing.positions.includes(pos)) existing.positions.push(pos)
        }
      }
    }
  }
  return [...byCapid.values()].sort((a, b) => a.name.localeCompare(b.name))
}
