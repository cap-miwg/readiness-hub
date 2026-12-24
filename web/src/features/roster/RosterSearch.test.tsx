import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import RosterSearch, { matchesMember } from './RosterSearch'

const member = { nameFirst: 'José', nameLast: 'Martín', capid: 123456 }
describe('member lookup', () => {
  it('matches all name or CAPID tokens regardless of accents, case or name order', () => {
    for (const query of ['', 'JOSE', 'Martin, Jose', '123456', 'martin 345']) expect(matchesMember(member, query)).toBe(true)
    for (const query of ['jose smith', '123457', 'martin 999']) expect(matchesMember(member, query)).toBe(false)
  })
  it('announces the matched count and returns keyboard focus when cleared', async () => {
    function Harness() {
      const [query, setQuery] = useState('Jose')
      return <RosterSearch query={query} onChange={setQuery} count={query ? 1 : 12} total={12} />
    }
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByRole('status')).toHaveTextContent('1 of 12 members match your search')
    await user.click(screen.getByRole('button', { name: 'Clear member search' }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('12 members')
    expect(screen.queryByRole('button', { name: 'Clear member search' })).not.toBeInTheDocument()
  })
})
