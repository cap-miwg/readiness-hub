import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { SENIOR_CAPID, CADET_CAPID, seniorProfile, levelDetailFor, esTreeFor, achievementDetailFor } from '../../test/fixtures/members'
import MemberProfileModal from './MemberProfileModal'
import LevelDetailModal from './LevelDetailModal'
import EsSkillTreeModal from './EsSkillTreeModal'
import AchievementDetailModal from './AchievementDetailModal'

const cases: { name: string; path: string; component: ReactElement; response: typeof seniorProfile | ReturnType<typeof levelDetailFor> | ReturnType<typeof esTreeFor> | ReturnType<typeof achievementDetailFor>; loaded: string }[] = [
  {
    name: 'member profile', path: `/api/members/${SENIOR_CAPID}`,
    component: <MemberProfileModal capid={SENIOR_CAPID} onClose={() => {}} />,
    response: seniorProfile, loaded: 'profile-level-card-L1',
  },
  {
    name: 'level detail', path: `/api/members/${SENIOR_CAPID}/level/L2P1`,
    component: <LevelDetailModal capid={SENIOR_CAPID} levelId="L2P1" memberName="Test Member" onClose={() => {}} />,
    response: levelDetailFor(SENIOR_CAPID, 'L2P1'), loaded: 'level-detail-groups',
  },
  {
    name: 'skill tree', path: `/api/members/${SENIOR_CAPID}/es/53/tree`,
    component: <EsSkillTreeModal capid={SENIOR_CAPID} achvId={53} memberName="Test Member" qualName="Test qualification" onClose={() => {}} />,
    response: esTreeFor(SENIOR_CAPID, 53), loaded: 'es-prereq-tree',
  },
  {
    name: 'achievement detail', path: `/api/members/${CADET_CAPID}/achievement/3`,
    component: <AchievementDetailModal capid={CADET_CAPID} achievementId={3} memberName="Test Cadet" onClose={() => {}} />,
    response: achievementDetailFor(CADET_CAPID, 3), loaded: 'cadet-achievement-groups',
  },
]

describe('Member detail request recovery', () => {
  it.each(cases)('retries $name without making the reader close their sheet', async ({ name, path, component, response, loaded }) => {
    let requests = 0
    server.use(http.get(path, () => {
      requests += 1
      return requests === 1
        ? HttpResponse.json({ error: 'temporarily unavailable' }, { status: 503 })
        : HttpResponse.json(response)
    }))
    const { user } = renderWithProviders(component)
    const retry = await screen.findByRole('button', { name: `Retry ${name}` })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(retry)
    await screen.findByTestId(loaded)
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(requests).toBe(2)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
