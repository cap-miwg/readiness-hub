import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import AsOfChip from './AsOfChip'
import { meta } from '../test/fixtures'
import { renderWithProviders } from '../test/render'

it('distinguishes an unknown extract date from an empty database and reports manual ingestion', async () => {
  const { user } = renderWithProviders(<AsOfChip meta={{ ...meta, downloadDate: null, ingestSchedule: null }} pending={false} nowMs={new Date(meta.lastIngestAt!).getTime()} />)
  await user.click(screen.getByRole('button', { name: 'Extract date unknown' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('Not supplied in this extract')
  expect(screen.getByRole('dialog')).toHaveTextContent('Manual ingest only')
  expect(screen.getByRole('dialog')).not.toHaveTextContent('Next expected')
})

it('includes the configured timezone with the ingest schedule', async () => {
  const { user } = renderWithProviders(<AsOfChip meta={{ ...meta, ingestSchedule: '0 4 * * *', ingestTimezone: 'America/Detroit' }} pending={false} nowMs={new Date(meta.lastIngestAt!).getTime()} />)
  await user.click(screen.getByRole('button'))
  expect(screen.getByRole('dialog')).toHaveTextContent('Daily at 04:00 (America/Detroit)')
})
