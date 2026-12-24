import { expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import { renderWithProviders } from '../../test/render'
import IngestPanel, { IngestResultSummary } from './IngestPanel'

it('disables all three import paths only when the server explicitly refuses them', async () => {
  const { user } = renderWithProviders(<IngestPanel devAuth ingestAllowed={false} />)
  await user.upload(screen.getByTestId('ingest-zip-input'), new File(['synthetic'], 'test.zip', { type: 'application/zip' }))
  await user.upload(screen.getByTestId('ingest-adoption-stats-input'), new File(['synthetic'], 'stats.csv', { type: 'text/csv' }))
  for (const id of ['ingest-zip-upload', 'ingest-fetch-now', 'ingest-adoption-upload']) {
    expect(screen.getByTestId(id)).toBeDisabled()
    expect(screen.getByTestId(id)).toHaveAccessibleDescription(/Imports are disabled for this session/)
  }
})

it.each([true, undefined])('keeps development fetch available when capability is %s', allowed => {
  renderWithProviders(<IngestPanel devAuth ingestAllowed={allowed} />)
  expect(screen.getByTestId('ingest-fetch-now')).toBeEnabled()
  expect(screen.queryByText(/Imports are disabled for this session/)).not.toBeInTheDocument()
})

it('keeps every file metric together in the compact mobile result', () => {
  renderWithProviders(<IngestResultSummary result={{
    ok: true, runId: 9, anchorOrgid: 100, downloadDate: '2026-09-05', error: null,
    skippedEntries: [], fileStats: [
      { file: 'SyntheticMember.txt', table: 'synthetic_members', rows: 1200, rejects: 2, droppedColumns: ['UnusedColumn'], droppedRows: 3 },
      { file: 'SyntheticDuty.txt', table: 'synthetic_duty', rows: 8, rejects: 0, droppedColumns: [] },
    ],
  }} />)
  const file = within(screen.getByTestId('ingest-file-SyntheticMember.txt'))
  expect(file.getByText('SyntheticMember.txt')).toBeInTheDocument()
  expect(file.getByText('synthetic_members')).toBeInTheDocument()
  expect(file.getByText('1,200')).toBeInTheDocument()
  expect(file.getByText('2')).toBeInTheDocument()
  expect(file.getByText('Has rejected rows')).toBeInTheDocument()
  expect(file.getByText('Filtered out')).toBeInTheDocument()
  expect(file.getByText('UnusedColumn')).toBeInTheDocument()
  expect(within(screen.getByTestId('ingest-file-SyntheticDuty.txt')).getByText('No rejected rows')).toBeInTheDocument()
})
