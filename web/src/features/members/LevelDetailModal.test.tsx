import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { MemberLevelDetailResponse } from '@shared/contracts'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { SENIOR_CAPID, levelDetailFor } from '../../test/fixtures/members'
import LevelDetailModal from './LevelDetailModal'

const cases: { name: string; patch: Partial<MemberLevelDetailResponse>; expected: string }[] = [
  { name: 'completed', patch: { status: 'completed', totalComp: 8, percent: 100 }, expected: 'All requirements complete.' },
  { name: 'legacy completed', patch: { status: 'completed', legacy: true }, expected: 'Completed on a legacy award on file.' },
  { name: 'ready', patch: { status: 'ready', totalComp: 8, percent: 100 }, expected: 'All required tasks complete. Ready to submit for approval.' },
  { name: 'pending approval', patch: { status: 'pending', totalComp: 8, percent: 100 }, expected: 'Submitted. Awaiting approval.' },
  { name: 'in progress', patch: { status: 'in-progress' }, expected: '3 of 8 required tasks complete.' },
  { name: 'not started', patch: { status: 'not-started', totalComp: 0, percent: 0 }, expected: 'Not started.' },
]

it.each(cases)('leads the $name level sheet with its recorded status and context', async ({ patch, expected }) => {
  server.use(http.get(`/api/members/${SENIOR_CAPID}/level/L2P1`, () => HttpResponse.json({ ...levelDetailFor(SENIOR_CAPID, 'L2P1'), ...patch })))
  renderWithProviders(<LevelDetailModal capid={SENIOR_CAPID} levelId="L2P1" memberName="Synthetic Member" onClose={() => {}} />)
  await screen.findByText(expected)
  expect(screen.getByRole('dialog', { name: 'Level 2 Part 1' })).toHaveAccessibleDescription('Synthetic Member')
})

it('does not invent a not-started result when the level record fails and no summary is available', async () => {
  server.use(http.get(`/api/members/${SENIOR_CAPID}/level/L2P1`, () => HttpResponse.json({ error: 'unavailable' }, { status: 503 })))
  renderWithProviders(<LevelDetailModal capid={SENIOR_CAPID} levelId="L2P1" memberName="Synthetic Member" onClose={() => {}} />)
  await screen.findByRole('button', { name: 'Retry level detail' })
  expect(screen.queryByText('Not started.')).not.toBeInTheDocument()
  expect(screen.queryByText('The summary above still applies.')).not.toBeInTheDocument()
})


it('explains a completed group that still lists alternative tasks', async () => {
  const detail = levelDetailFor(SENIOR_CAPID, 'L2P1')
  server.use(http.get(`/api/members/${SENIOR_CAPID}/level/L2P1`, () => HttpResponse.json({
    ...detail,
    groups: [{ ...detail.groups[0], required: 1, completedCount: 1, tasks: detail.groups[0]!.tasks.slice(0, 2).map((task, index) => ({ ...task, completed: index === 0 })) }],
  })))
  renderWithProviders(<LevelDetailModal capid={SENIOR_CAPID} levelId="L2P1" memberName="Synthetic Member" onClose={() => {}} />)
  await screen.findByText('1 of 1 required')
  expect(screen.getByText('This group requires 1 of the 2 listed tasks.')).toBeInTheDocument()
  expect(screen.getByText('Task 2')).toHaveTextContent('Task 2')
})
