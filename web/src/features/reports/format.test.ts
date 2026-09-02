/*
 * Pure-function tests for the report catalog helpers (features/reports/format.ts):
 * the category partition the Reports page renders as subheadings, the
 * first-match rule that decides where a multi-tag report lives, and the cell
 * and slug formatters the CSV and PDF exports share.
 */
import { describe, expect, it } from 'vitest'
import {
  formatCell,
  formatTagLabel,
  groupByCategory,
  primaryCategory,
  REPORT_CATEGORIES,
  slugify,
} from './format'
import {
  reportCadetNoPromotion,
  reportCatalog,
  reportDiscrepancies,
  reportMembershipLapse,
  reportPromotion,
  reportRosterExport,
  reportTraining,
} from '../../test/fixtures/pages-reports'

describe('primaryCategory', () => {
  it('assigns the first REPORT_CATEGORIES group that claims any of the report tags', () => {
    expect(primaryCategory(reportTraining)).toBe('Education & training')
    // Claimed through 'duty assignment', a secondary tag of the same group.
    expect(primaryCategory(reportDiscrepancies)).toBe('Education & training')
    expect(primaryCategory(reportCadetNoPromotion)).toBe('Cadet achievements')
  })

  it('first match wins when a later group also claims a tag (membership before compliance)', () => {
    expect(reportMembershipLapse.tags).toContain('compliance')
    expect(primaryCategory(reportMembershipLapse)).toBe('Membership & recruiting')
  })

  it('treats readiness as the residual group, listed last so it never steals a report', () => {
    expect(REPORT_CATEGORIES[REPORT_CATEGORIES.length - 1]?.label).toBe('Readiness')
    expect(primaryCategory(reportPromotion)).toBe('Readiness')
  })

  it('falls back to the Other label when no group claims any tag', () => {
    expect(primaryCategory(reportRosterExport)).toBe('Other reports')
  })
})

describe('groupByCategory', () => {
  it('buckets in REPORT_CATEGORIES order, drops empty groups, and appends Other last', () => {
    const groups = groupByCategory(reportCatalog)
    expect(groups.map(g => g.label)).toEqual([
      'Education & training',
      'Cadet achievements',
      'Membership & recruiting',
      'Readiness',
      'Other reports',
    ])
    expect(groups.map(g => g.reports.map(r => r.id))).toEqual([
      ['training', 'discrepancies'],
      ['cadet-no-promotion'],
      ['membership-lapse'],
      ['promotion'],
      ['roster-export'],
    ])
  })

  it('keeps the input order inside a group', () => {
    const groups = groupByCategory([...reportCatalog].reverse())
    expect(groups[0]?.label).toBe('Education & training')
    expect(groups[0]?.reports.map(r => r.id)).toEqual(['discrepancies', 'training'])
  })

  it('returns no groups for an empty catalog', () => {
    expect(groupByCategory([])).toEqual([])
  })

  it('omits the Other group entirely when every report has a home', () => {
    const groups = groupByCategory(reportCatalog.filter(r => r.id !== 'roster-export'))
    expect(groups.map(g => g.label)).not.toContain('Other reports')
  })
})

describe('formatTagLabel', () => {
  it('title-cases each word and leaves the ampersand alone', () => {
    expect(formatTagLabel('education & training')).toBe('Education & Training')
    expect(formatTagLabel('achievements')).toBe('Achievements')
    expect(formatTagLabel('duty assignment')).toBe('Duty Assignment')
  })
})

describe('formatCell', () => {
  it('renders nullish as empty, booleans as Yes/No, and finite numbers as digits', () => {
    expect(formatCell(null)).toBe('')
    expect(formatCell(undefined)).toBe('')
    expect(formatCell(true)).toBe('Yes')
    expect(formatCell(false)).toBe('No')
    expect(formatCell(12)).toBe('12')
    expect(formatCell(Number.NaN)).toBe('')
  })

  it('passes strings through and joins arrays with "; ", skipping empty members', () => {
    expect(formatCell('Capt Doe, Jane')).toBe('Capt Doe, Jane')
    expect(formatCell(['GTM3', null, 'UDF'])).toBe('GTM3; UDF')
  })

  it('serialises an object cell as JSON rather than "[object Object]"', () => {
    expect(formatCell({ a: 1 })).toBe('{"a":1}')
  })
})

describe('slugify', () => {
  it('lowercases, collapses runs of non-alphanumerics to one dash, and trims edge dashes', () => {
    expect(slugify('Monroe Composite Squadron')).toBe('monroe-composite-squadron')
    expect(slugify('Track/Duty Discrepancies')).toBe('track-duty-discrepancies')
    expect(slugify(' Cadets - No Promotion in 120 Days ')).toBe('cadets-no-promotion-in-120-days')
  })
})
