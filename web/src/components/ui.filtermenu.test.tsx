/*
 * FilterMenu: the roster/report filter control. Guards the menu semantics the
 * design review added (aria-haspopup, role="menu" named by the label,
 * menuitemcheckbox + aria-checked, Up/Down roving focus), the AA-readable
 * option counts, the search field threshold, dismissal, and the kit-wide
 * touch floor on the trigger, the options and "Clear selection".
 *
 * The known keyboard gap (Escape does not return focus to the trigger, audit
 * R3) is recorded as a todo so it stays visible rather than silently untested.
 */
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterMenu, type FilterOption } from './ui'
import { expectNoA11yViolations } from '../test/axe'
import { manyOptions, rankOptions } from '../test/fixtures/kit'

function Harness({
  options = rankOptions,
  initial = [],
  searchable,
  onChange,
}: {
  options?: readonly FilterOption[]
  initial?: string[]
  searchable?: boolean
  onChange?: (v: string[]) => void
}) {
  const [selected, setSelected] = useState<string[]>(initial)
  return (
    <FilterMenu
      label="Rank"
      options={options}
      selected={selected}
      searchable={searchable}
      onChange={v => {
        setSelected(v)
        onChange?.(v)
      }}
    />
  )
}

const trigger = () => screen.getByRole('button', { name: /^Rank/ })

describe('FilterMenu', () => {
  it('announces itself as a menu trigger and shows a count badge only when something is selected', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(within(trigger()).queryByText(/^\d+$/)).not.toBeInTheDocument()

    await user.click(trigger())
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
    unmount()

    // Selection state lives in the harness, so mount fresh rather than rerender.
    render(<Harness initial={['nco', 'officer']} />)
    expect(within(trigger()).getByText('2')).toBeInTheDocument()
  })

  it('opens a menu named by the label whose options are checkboxes reflecting the selection', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['nco']} />)
    await user.click(trigger())

    const menu = screen.getByRole('menu', { name: 'Rank' })
    const items = within(menu).getAllByRole('menuitemcheckbox')
    expect(items).toHaveLength(rankOptions.length)
    expect(within(menu).getByRole('menuitemcheckbox', { name: /NCO/ })).toHaveAttribute('aria-checked', 'true')
    expect(within(menu).getByRole('menuitemcheckbox', { name: /Officer/ })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('renders option counts in the readable ink token, not the decorative muted one (WCAG AA)', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(trigger())
    const nco = screen.getByRole('menuitemcheckbox', { name: /NCO/ })
    const count = within(nco).getByText('4')
    expect(count.className).toMatch(/\btext-ink2\b/)
    expect(count.className).not.toMatch(/\btext-muted\b/)
  })

  it('toggles a value on and off through onChange', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={['nco']} onChange={onChange} />)
    await user.click(trigger())

    await user.click(screen.getByRole('menuitemcheckbox', { name: /Officer/ }))
    expect(onChange).toHaveBeenLastCalledWith(['nco', 'officer'])

    await user.click(screen.getByRole('menuitemcheckbox', { name: /NCO/ }))
    expect(onChange).toHaveBeenLastCalledWith(['officer'])
  })

  it('moves focus with ArrowDown / ArrowUp and wraps at both ends', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(trigger())
    const items = screen.getAllByRole('menuitemcheckbox')

    items[0]?.focus()
    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(items[2]).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(items[0]).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(items[2]).toHaveFocus()
  })

  it('shows a search field for more than eight options and filters by label', async () => {
    const user = userEvent.setup()
    render(<Harness options={manyOptions} />)
    await user.click(trigger())
    expect(screen.getAllByRole('menuitemcheckbox')).toHaveLength(manyOptions.length)

    // 'logis' rather than 'log': the filter is a substring match on the label,
    // and 'log' would also hit "Information Technology".
    await user.type(screen.getByPlaceholderText('Search...'), 'logis')
    const visible = screen.getAllByRole('menuitemcheckbox')
    expect(visible).toHaveLength(1)
    expect(visible[0]).toHaveTextContent('Logistics')

    await user.clear(screen.getByPlaceholderText('Search...'))
    await user.type(screen.getByPlaceholderText('Search...'), 'zzz')
    expect(screen.queryAllByRole('menuitemcheckbox')).toHaveLength(0)
    expect(screen.getByText('No matches')).toBeInTheDocument()
  })

  it('hides the search field for a short list unless `searchable` forces it', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.click(trigger())
    expect(screen.queryByPlaceholderText('Search...')).not.toBeInTheDocument()
    unmount()

    render(<Harness searchable />)
    await user.click(trigger())
    expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument()
  })

  it('closes on Escape and on a pointer press outside', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(trigger())
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')

    await user.click(trigger())
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('returns focus to the trigger on Escape instead of dropping it to body', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(trigger())
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('offers "Clear selection" only when something is selected, and it empties the selection', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { unmount } = render(<Harness onChange={onChange} />)
    await user.click(trigger())
    expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()
    unmount()

    render(<Harness initial={['nco']} onChange={onChange} />)
    await user.click(trigger())
    await user.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(onChange).toHaveBeenLastCalledWith([])
    expect(within(trigger()).queryByText(/^\d+$/)).not.toBeInTheDocument()
  })

  it('carries the kit-wide touch floor (max-lg, never max-sm) on trigger, options and Clear selection', async () => {
    const user = userEvent.setup()
    render(<Harness initial={['nco']} />)
    const floor = /\bmax-lg:min-h-11\b/
    expect(trigger().className).toMatch(floor)
    expect(trigger().className).not.toMatch(/\bmax-sm:/)

    await user.click(trigger())
    for (const item of screen.getAllByRole('menuitemcheckbox')) {
      expect(item.className).toMatch(floor)
      expect(item.className).not.toMatch(/\bmax-sm:/)
    }
    const clear = screen.getByRole('button', { name: 'Clear selection' })
    expect(clear.className).toMatch(floor)
    expect(clear.className).not.toMatch(/\bmax-sm:/)
  })

  it('has no accessibility violations open with a selection and a search field', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness options={manyOptions} initial={['finance']} />)
    await user.click(trigger())
    expect(screen.getByRole('menu', { name: 'Rank' })).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})
