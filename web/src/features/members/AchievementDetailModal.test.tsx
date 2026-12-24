import { expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/msw'
import { CADET_CAPID, achievementDetailFor } from '../../test/fixtures/members'
import AchievementDetailModal from './AchievementDetailModal'

it('distinguishes an empty requirement record from completed work', async () => {
  server.use(http.get(`/api/members/${CADET_CAPID}/achievement/3`, () => HttpResponse.json({
    ...achievementDetailFor(CADET_CAPID, 3), requirements: [], completed: 0, total: 0, completionPercent: 0,
  })))
  renderWithProviders(<AchievementDetailModal capid={CADET_CAPID} achievementId={3} memberName="Synthetic Cadet" onClose={() => {}} />)
  await screen.findByText('No requirement detail recorded')
  expect(screen.queryByText(/0 of 0 requirements complete/)).not.toBeInTheDocument()
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Synthetic Cadet')
})
