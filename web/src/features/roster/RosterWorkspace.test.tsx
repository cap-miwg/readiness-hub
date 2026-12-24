import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CardDirectory } from './RosterWorkspace'

const rows = Array.from({length:40},(_,index)=>index+1)
const props = {rowKey:(row:number)=>row,render:(row:number)=><button>Member {row}</button>,empty:<p>No matching members</p>}
describe('progress card directory',()=>{
  it('paginates the complete roster and moves focus back to the new cards',async()=>{
    const user=userEvent.setup()
    render(<CardDirectory {...props} rows={rows} resetKey="all" />)
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1–18 of 40 members')
    expect(screen.getByRole('button',{name:'Previous member page'})).toBeDisabled()
    await user.click(screen.getByRole('button',{name:'Next member page'}))
    expect(screen.getByRole('status')).toHaveTextContent('Showing 19–36 of 40 members')
    expect(screen.queryByRole('button',{name:'Member 1'})).not.toBeInTheDocument()
    expect(screen.getByLabelText('Member progress cards')).toHaveFocus()
    await user.click(screen.getByRole('button',{name:'Next member page'}))
    expect(screen.getByRole('status')).toHaveTextContent('Showing 37–40 of 40 members')
    expect(screen.getByRole('button',{name:'Next member page'})).toBeDisabled()
    await user.click(screen.getByRole('button',{name:'Previous member page'}))
    expect(screen.getByRole('button',{name:'Member 19'})).toBeInTheDocument()
  })
  it('resets pagination when scope or filters change and handles empty results',async()=>{
    const user=userEvent.setup()
    const {rerender}=render(<CardDirectory {...props} rows={rows} resetKey="all" />)
    await user.click(screen.getByRole('button',{name:'Next member page'}))
    rerender(<CardDirectory {...props} rows={rows.slice(0,22)} resetKey="filtered" />)
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1–18 of 22 members')
    rerender(<CardDirectory {...props} rows={[]} resetKey="empty" />)
    expect(screen.getByText('No matching members')).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Next member page'})).not.toBeInTheDocument()
  })
})
