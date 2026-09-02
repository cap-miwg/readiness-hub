/*
 * Exemplar a11y test: proves the axe adapter runs in jsdom and establishes the
 * pattern for the page sweep (TEST_PLAN.md area H). Component mode here; page
 * tests pass { pageLevel: true } to keep the landmark rules on.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Button, Card, FilterMenu, VerdictMark } from '../components/ui'
import { expectNoA11yViolations, runAxe } from './axe'

describe('axe adapter', () => {
  it('passes a clean kit composition (Card, Button, closed FilterMenu, VerdictMark)', async () => {
    const { container } = render(
      <Card title="Unit health" actions={<Button variant="outline">Open</Button>}>
        <p>Nine members are ready for promotion.</p>
        <VerdictMark kind="action" label="2 expired" />
        <FilterMenu
          label="Rank"
          options={[{ value: 'officer', label: 'Officer', count: 12 }]}
          selected={[]}
          onChange={vi.fn()}
        />
      </Card>,
    )
    await expectNoA11yViolations(container)
  })

  it('passes with the FilterMenu open (menu / menuitemcheckbox semantics)', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <FilterMenu
        label="Rank"
        options={[
          { value: 'officer', label: 'Officer', count: 12 },
          { value: 'nco', label: 'NCO', count: 4 },
        ]}
        selected={['nco']}
        onChange={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: /Rank/ }))
    expect(screen.getByRole('menu', { name: 'Rank' })).toBeInTheDocument()
    expect(screen.getByRole('menuitemcheckbox', { name: /NCO/ })).toHaveAttribute('aria-checked', 'true')
    await expectNoA11yViolations(container)
  })

  it('reports a real violation with a readable message (an unlabeled control)', async () => {
    const { container } = render(<button type="button" aria-hidden="false" />)
    const results = await runAxe(container)
    expect(results.violations.map(v => v.id)).toContain('button-name')
  })
})
