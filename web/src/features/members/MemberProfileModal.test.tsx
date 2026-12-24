/*
 * MemberProfileModal: the member briefing sheet, rendered against the area E
 * fixtures over MSW. The design review's findings this file pins:
 * - a completed level shows its completion date and NEVER the task fraction,
 *   even when required tasks were logged against it (197-216);
 * - every date renders through fmtDate, never as a raw ISO timestamp;
 * - no date of birth or age text for any member, only an "Under 18" marker on
 *   cadets (CLAUDE.md section 5, minor PII);
 * - the member's name is the modal's title bar and is not repeated in the body;
 * - section markers use the settled glyph vocabulary (GraduationCap for the
 *   Cadet Program, LifeBuoy for Emergency Services, ShieldCheck for the
 *   evaluator; the Star is reserved for cadet honor credit).
 *
 * Locale note: expected dates are built with the same Intl options fmtDate
 * uses (see shared.test.ts), never hard-coded.
 */
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { expectNoA11yViolations } from '../../test/axe'
import {
  CADET_CAPID,
  SENIOR_CAPID,
  UNIT_LABEL,
  cadetProfile,
  handlers as memberHandlers,
  seniorLevels,
  seniorProfile,
} from '../../test/fixtures/members'
import MemberProfileModal from './MemberProfileModal'

const OPTS: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const expectedDate = (y: number, m1: number, d: number) =>
  new Date(y, m1 - 1, d).toLocaleDateString(undefined, OPTS)

const SENIOR_TITLE = 'Capt Testerson, Avery'
const RAW_TIMESTAMP = /\d{4}-\d{2}-\d{2}T/
const RAW_ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/

/** The pages' contract: a controlled `capid`, cleared by onClose. */
function Harness({ initialCapid }: { initialCapid: number }) {
  const [capid, setCapid] = useState<number | null>(initialCapid)
  return <MemberProfileModal capid={capid} onClose={() => setCapid(null)} />
}

async function openSenior() {
  const r = renderWithProviders(<Harness initialCapid={SENIOR_CAPID} />)
  await screen.findByTestId('profile-level-card-L1')
  return { ...r, dialog: screen.getByRole('dialog') }
}

async function openCadet() {
  const r = renderWithProviders(<Harness initialCapid={CADET_CAPID} />)
  await screen.findByTestId('cadet-tig')
  return { ...r, dialog: screen.getByRole('dialog') }
}

beforeEach(() => {
  server.use(...memberHandlers)
})

describe('MemberProfileModal', () => {
  it('is named by the member (rank, last, first) and shows that name exactly once', async () => {
    const { dialog } = await openSenior()
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName(SENIOR_TITLE)
    expect(screen.getByRole('heading', { level: 2, name: SENIOR_TITLE })).toBeInTheDocument()

    // The title bar carries the name; the body leads with the identity row
    // instead of repeating it (the duplicate line was removed).
    const occurrences = dialog.textContent?.match(/Testerson, Avery/g) ?? []
    expect(occurrences).toHaveLength(1)
    expect(dialog.textContent).not.toContain(seniorProfile.fullName + ' ' + seniorProfile.fullName)
  })

  it('renders the identity row: CAPID, unit, member type, then joined and expires as human dates', async () => {
    const { dialog } = await openSenior()
    expect(within(dialog).getByText(/CAPID 900101/)).toHaveTextContent(
      `CAPID ${SENIOR_CAPID} · ${UNIT_LABEL} · SENIOR`,
    )
    expect(within(dialog).getByText(`Joined: ${expectedDate(2021, 3, 14)}`)).toBeInTheDocument()
    expect(within(dialog).getByText(`Expires: ${expectedDate(2027, 3, 31)}`)).toBeInTheDocument()
    expect(within(dialog).getByText(`Date of rank: ${expectedDate(2024, 2, 20)}`)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: seniorProfile.email ?? '' })).toHaveAttribute(
      'href',
      `mailto:${seniorProfile.email}`,
    )
  })

  it('shows a completed level as "Completed <date>" with no task fraction, even when totalReq > 0', async () => {
    // The regression precondition: Level 1 is complete AND has logged tasks.
    expect(seniorLevels.L1.status).toBe('completed')
    expect(seniorLevels.L1.totalReq).toBeGreaterThan(0)

    await openSenior()
    const l1 = screen.getByTestId('profile-level-card-L1')
    expect(l1).toHaveTextContent(`Completed ${expectedDate(2019, 6, 15)}`)
    expect(l1.textContent).not.toMatch(/\d+ of \d+ required tasks/)
    expect(within(l1).getByText('Completed', { selector: 'span.sr-only, span, div' })).toBeInTheDocument()
  })

  it('shows the task fraction for an in-progress level and never a completion date', async () => {
    await openSenior()
    const l2p1 = screen.getByTestId('profile-level-card-L2P1')
    expect(l2p1).toHaveTextContent('3 of 8 required tasks')
    expect(l2p1).toHaveTextContent('In progress')
    expect(l2p1.textContent).not.toMatch(/Completed/)
    // The bar is decorative (aria-hidden) because the fraction above states the
    // figure, so it is queried with hidden: true to read the value it draws.
    expect(within(l2p1).getByRole('progressbar', { hidden: true })).toHaveAttribute('aria-valuenow', '38')

    // A never-started level with no task data says so rather than "0 of 0".
    expect(screen.getByTestId('profile-level-card-L3')).toHaveTextContent('No task data')
  })

  it('renders every date through fmtDate: no raw ISO timestamps or yyyy-mm-dd anywhere in the sheet', async () => {
    const { dialog } = await openSenior()
    const text = dialog.textContent ?? ''
    expect(text).not.toMatch(RAW_TIMESTAMP)
    expect(text).not.toMatch(RAW_ISO_DATE)
    // The promotion block and assignments also go through fmtDate.
    expect(text).toContain(`TIG eligible on: ${expectedDate(2028, 2, 20)}`)
    expect(text).toContain(`Assigned: ${expectedDate(2023, 1, 10)}`)
    expect(text).toContain(`Awarded: ${expectedDate(2022, 11, 2)}`)
  })

  it('renders no date of birth, no age, and no Under 18 marker for an adult senior', async () => {
    expect(seniorProfile.age).toBeGreaterThanOrEqual(18)
    expect(seniorProfile.restricted).toBeUndefined()

    const { dialog } = await openSenior()
    const text = dialog.textContent ?? ''
    expect(text).not.toMatch(/date of birth|\bDOB\b/i)
    expect(text).not.toMatch(/\bage\b/i)
    expect(text).not.toMatch(new RegExp(`\\b${seniorProfile.age}\\b`))
    expect(screen.queryByText('Under 18')).not.toBeInTheDocument()
    expect(text).not.toMatch(/Parent\/Guardian/)
  })

  it('for a cadet under 18 renders only the Under 18 marker, never the age itself or a DOB', async () => {
    expect(cadetProfile.age).not.toBeNull()
    expect(cadetProfile.age as number).toBeLessThan(18)

    const { dialog } = await openCadet()
    expect(dialog).toHaveAccessibleName('C/TSgt Sample, Riley')
    expect(within(dialog).getByText('Under 18')).toBeInTheDocument()

    const text = dialog.textContent ?? ''
    expect(text).not.toMatch(new RegExp(`\\b${cadetProfile.age}\\b`))
    expect(text).not.toMatch(/\bage\b/i)
    expect(text).not.toMatch(/date of birth|\bDOB\b/i)
    // A viewer-shaped payload has no restricted block, so no guardian contact.
    expect(text).not.toMatch(/Parent\/Guardian/)
    expect(text).not.toMatch(RAW_TIMESTAMP)
    expect(text).not.toMatch(RAW_ISO_DATE)
  })

  it('marks sections with the settled glyphs: GraduationCap for Cadet Program, LifeBuoy for ES, never a Star', async () => {
    const { dialog } = await openCadet()

    const cadetHeading = screen.getByRole('heading', { level: 3, name: 'Cadet Program' })
    expect(cadetHeading.querySelector('svg.lucide-graduation-cap')).not.toBeNull()
    expect(cadetHeading.querySelector('svg.lucide-star')).toBeNull()

    const esHeading = screen.getByRole('heading', { level: 3, name: 'Emergency Services Qualifications' })
    expect(esHeading.querySelector('svg.lucide-life-buoy')).not.toBeNull()
    expect(esHeading.querySelector('svg.lucide-star')).toBeNull()

    // No section header anywhere in the sheet borrows the honor-credit star.
    expect(dialog.querySelectorAll('h3 svg.lucide-star')).toHaveLength(0)
    // Every section glyph is decorative; the heading text is the name.
    for (const svg of dialog.querySelectorAll('h3 svg')) {
      expect(svg).toHaveAttribute('aria-hidden')
    }
  })

  it('marks the evaluator with a ShieldCheck and sr text, and expiring/expired quals with labelled verdict marks', async () => {
    await openSenior()
    const quals = screen.getByTestId('es-quals')
    expect(quals.querySelector('svg.lucide-shield-check')).not.toBeNull()
    expect(quals.querySelector('svg.lucide-star')).toBeNull()
    expect(within(quals).getByText('skills evaluator')).toHaveClass('sr-only')
    expect(within(quals).getByTitle('Skills evaluator (SET)')).toBeInTheDocument()

    expect(within(quals).getByText('Expiring soon')).toBeInTheDocument()
    expect(within(quals).getByText('Warning:')).toHaveClass('sr-only')
    expect(within(quals).getByText('Expired')).toBeInTheDocument()
    expect(within(quals).getByText('Alert:')).toHaveClass('sr-only')
    expect(quals).toHaveTextContent(`Expires ${expectedDate(2026, 10, 1)}`)
  })

  it('renders the six level cards as real buttons with no focus-ring reset, and a click opens the level detail', async () => {
    const { user } = await openSenior()
    const cards = screen.getAllByTestId(/^profile-level-card-/)
    expect(cards).toHaveLength(6)
    for (const card of cards) {
      expect(card.tagName).toBe('BUTTON')
      expect(card.className).not.toMatch(/outline-none/)
    }

    await user.click(screen.getByTestId('profile-level-card-L2P1'))
    await screen.findByTestId('level-detail-modal')
    expect(screen.getByRole('dialog', { name: 'Level 2 Part 1' })).toHaveAccessibleDescription(SENIOR_TITLE)
    expect(await screen.findByTestId('level-detail-groups')).toHaveTextContent('Core tasks')
  })

  it('closes on Escape (Modal contract) and shows an error banner when the member cannot be loaded', async () => {
    const { user } = await openSenior()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    renderWithProviders(<Harness initialCapid={900999} />)
    const banner = await screen.findByRole('alert')
    expect(banner).toHaveTextContent('Could not load member 900999')
    expect(banner).toHaveTextContent('Member not found')
  })

  it('hides the level-card bars beside their task text and names the cadet Next bar', async () => {
    const senior = await openSenior()
    // The level cards print "N of M required tasks" / "Completed <date>" under
    // each bar, so the bars are decorative and out of the accessibility tree.
    expect(within(senior.container).queryAllByRole('progressbar')).toHaveLength(0)
    expect(within(senior.container).getAllByRole('progressbar', { hidden: true }).length).toBeGreaterThan(0)
    senior.unmount()

    const cadet = await openCadet()
    expect(
      within(cadet.container).getByRole('progressbar', { name: 'Next achievement requirements progress' }),
    ).toBeInTheDocument()
  })

  it('passes axe for the senior and the cadet sheet', async () => {
    const senior = await openSenior()
    await expectNoA11yViolations(senior.container)
    senior.unmount()

    const cadet = await openCadet()
    await expectNoA11yViolations(cadet.container)
  })
})


it('distinguishes an unrecorded cadet phase and validity date without repeating the same status', async () => {
  const cadet = cadetProfile.detail.cadet!
  server.use(http.get(`/api/members/${CADET_CAPID}`, () => HttpResponse.json({
    ...cadetProfile, cadetState: 'NOT_STARTED',
    detail: { ...cadetProfile.detail, cadet: {
      ...cadet, phase: 0,
      promotion: { ...cadet.promotion, message: 'Not started' },
      hfz: cadet.hfz ? { ...cadet.hfz, validUntil: null } : null,
    } },
  })))
  const { dialog } = await openCadet()
  expect(within(dialog).getByText('Phase not recorded')).toBeInTheDocument()
  expect(within(dialog).queryByText('Phase 0')).not.toBeInTheDocument()
  const next = within(dialog).getByText('Next achievement').parentElement!
  expect(within(next).getAllByText('Not started')).toHaveLength(1)
  expect(screen.getByTestId('cadet-hfz')).not.toHaveTextContent('Valid until:')
})

it('labels promotion readiness separately from checklist progress and achievement approval', async () => {
  const cadet = cadetProfile.detail.cadet!
  const requirements = cadet.nextRequirements!.requirements.map(requirement => ({
    ...requirement,
    completed: requirement.key === 'timeInGrade',
    value: requirement.key === 'timeInGrade' ? 'No time in grade requirement' : null,
  }))
  server.use(
    http.get(`/api/members/${CADET_CAPID}`, () => HttpResponse.json({
      ...cadetProfile, cadetState: 'NOT_STARTED',
      detail: { ...cadetProfile.detail, cadet: {
        ...cadet, phase: 0, currentAchievement: 0, approvedAchievements: [], nextAchievement: 1,
        nextAchievementName: 'Achievement 1 (Curry)',
        promotion: { state: 'NOT_STARTED', message: 'Not started' },
        nextRequirements: { achievementId: 1, requirements, completed: requirements.filter(r => r.completed), pending: requirements.filter(r => !r.completed), completionPercent: 12.5 },
      } },
    })),
    http.get(`/api/members/${CADET_CAPID}/achievement/1`, () => HttpResponse.json({
      capid: CADET_CAPID, achievementId: 1, publicNumber: 1, name: 'Achievement 1 (Curry)',
      rank: 'C/Amn', approved: false, completed: 1, total: 8, completionPercent: 12.5, requirements,
    })),
  )
  const { user, dialog } = await openCadet()
  const next = within(dialog).getByText('Next achievement').parentElement!
  expect(within(next).getByText('Promotion readiness:')).toBeInTheDocument()
  expect(within(next).getByText('Not started')).toBeInTheDocument()
  expect(screen.getByTestId('cadet-requirements')).toHaveTextContent('1 of 8 complete')
  expect(screen.getByTestId('cadet-tig')).toHaveTextContent('The next achievement record has no time in grade requirement.')
  expect(screen.getByTestId('cadet-tig')).toHaveTextContent('Standard TIG date:')
  await user.click(screen.getByTestId('cadet-phase-timeline').querySelector('button')!)
  const detail = await screen.findByTestId('cadet-achievement-modal')
  expect(await within(detail).findByText('Approval not recorded')).toBeInTheDocument()
  expect(within(detail).getByText('1 of 8 requirements complete')).toBeInTheDocument()
  expect(within(detail).queryByText('In progress')).not.toBeInTheDocument()
})
