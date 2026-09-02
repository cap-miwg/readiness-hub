/*
 * DataTable: the roster table. Guards the keyboard path the design review
 * added (a real button in the first cell when a row is clickable: Tab-reachable,
 * fires on Enter and Space, named from the cell or `rowLabel`, no double-fire
 * with the row's own onClick), the preserved table semantics, sorting with
 * nulls last in both directions, the mobile card variant, and the empty state.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DataTable } from './ui'
import { expectNoA11yViolations } from '../test/axe'
import { fullName, people, personColumns, type Person } from '../test/fixtures/kit'

const rowKey = (p: Person) => p.capid

/** First-cell text of every body row, in display order. */
function firstCells(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map(r => within(r).getAllByRole('cell')[0]?.textContent ?? '')
}

describe('DataTable', () => {
  it('keeps table semantics: one header row plus one row per record, a column header per column', () => {
    render(<DataTable columns={personColumns()} rows={people} rowKey={rowKey} />)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader')).toHaveLength(4)
    expect(screen.getAllByRole('row')).toHaveLength(people.length + 1)
  })

  it('with onRowClick, the first cell holds a real button named by the cell text', () => {
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} onRowClick={vi.fn()} />)
    for (const p of people) {
      const btn = screen.getByRole('button', { name: fullName(p) })
      expect(btn.closest('td')).toBe(btn.closest('tr')?.querySelector('td'))
    }
    expect(screen.getAllByRole('button')).toHaveLength(people.length)
  })

  it('names the row control from `rowLabel` when provided', () => {
    render(
      <DataTable
        columns={personColumns({ sortable: false })}
        rows={people}
        rowKey={rowKey}
        onRowClick={vi.fn()}
        rowLabel={p => `Open profile for ${fullName(p)}`}
      />,
    )
    expect(screen.getByRole('button', { name: 'Open profile for Doe, Jane' })).toBeInTheDocument()
  })

  it('is reachable by Tab and fires onRowClick exactly once on Enter and on Space', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} onRowClick={onRowClick} />)

    await user.tab()
    const first = screen.getByRole('button', { name: 'Doe, Jane' })
    expect(first).toHaveFocus()

    await user.keyboard('{Enter}')
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenLastCalledWith(people[0])

    await user.keyboard('[Space]')
    expect(onRowClick).toHaveBeenCalledTimes(2)
    expect(onRowClick).toHaveBeenLastCalledWith(people[0])
  })

  it('does not double-fire: the cell button stops propagation to the row onClick', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} onRowClick={onRowClick} />)

    await user.click(screen.getByRole('button', { name: 'Roe, Eric' }))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenLastCalledWith(people[1])
  })

  it('keeps the mouse path: clicking elsewhere on the row also opens it once', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} onRowClick={onRowClick} />)

    await user.click(screen.getByText('MI-001'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick).toHaveBeenLastCalledWith(people[1])
  })

  it('highlights the whole row while its control is focused (focus-within token on the tr)', () => {
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} onRowClick={vi.fn()} />)
    const tr = screen.getByRole('button', { name: 'Doe, Jane' }).closest('tr')
    expect(tr?.className).toMatch(/\bfocus-within:bg-sunken\b/)
  })

  it('renders no buttons and no clickable rows without onRowClick', () => {
    render(<DataTable columns={personColumns({ sortable: false })} rows={people} rowKey={rowKey} />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    const tr = screen.getByText('Doe, Jane').closest('tr')
    expect(tr?.className).not.toMatch(/cursor-pointer/)
  })

  it('sorts a numeric column ascending then descending, with null last both ways', async () => {
    const user = userEvent.setup()
    render(<DataTable columns={personColumns()} rows={people} rowKey={rowKey} />)
    const rankHeader = screen.getByRole('columnheader', { name: 'Rank' })
    expect(rankHeader).not.toHaveAttribute('aria-sort')

    await user.click(within(rankHeader).getByRole('button'))
    expect(rankHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(firstCells()).toEqual(['Roe, Eric', 'Voe, Sam', 'Doe, Jane', 'Poe, Ana'])

    await user.click(within(rankHeader).getByRole('button'))
    expect(rankHeader).toHaveAttribute('aria-sort', 'descending')
    expect(firstCells()).toEqual(['Doe, Jane', 'Voe, Sam', 'Roe, Eric', 'Poe, Ana'])
  })

  it('sorts a Date column with null last and honours initialSort', async () => {
    const user = userEvent.setup()
    render(
      <DataTable
        columns={personColumns()}
        rows={people}
        rowKey={rowKey}
        initialSort={{ key: 'joined', dir: 'asc' }}
      />,
    )
    const joined = screen.getByRole('columnheader', { name: 'Joined' })
    expect(joined).toHaveAttribute('aria-sort', 'ascending')
    expect(firstCells()).toEqual(['Roe, Eric', 'Voe, Sam', 'Doe, Jane', 'Poe, Ana'])

    await user.click(within(joined).getByRole('button'))
    expect(joined).toHaveAttribute('aria-sort', 'descending')
    expect(firstCells()).toEqual(['Doe, Jane', 'Voe, Sam', 'Roe, Eric', 'Poe, Ana'])
  })

  it('with mobileCard, hides the table below md and renders one real button card per row', () => {
    const { container } = render(
      <DataTable
        columns={personColumns({ sortable: false })}
        rows={people}
        rowKey={rowKey}
        onRowClick={vi.fn()}
        mobileCard={p => <span>{fullName(p)}</span>}
      />,
    )
    const tableWrap = screen.getByRole('table').parentElement
    expect(tableWrap?.className).toMatch(/\bhidden\b/)
    expect(tableWrap?.className).toMatch(/\bmd:block\b/)

    const cards = container.querySelector<HTMLElement>('.md\\:hidden')
    expect(cards).not.toBeNull()
    expect(within(cards as HTMLElement).getAllByRole('button')).toHaveLength(people.length)
  })

  it('renders the empty slot instead of a table when there are no rows', () => {
    render(
      <DataTable columns={personColumns()} rows={[]} rowKey={rowKey} empty={<p>No members match these filters.</p>} />,
    )
    expect(screen.getByText('No members match these filters.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('has no accessibility violations as a clickable, sortable roster', async () => {
    const { container } = render(
      <DataTable columns={personColumns()} rows={people} rowKey={rowKey} onRowClick={vi.fn()} />,
    )
    await expectNoA11yViolations(container)
  })
})
