import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import axe from 'axe-core'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startSignIn } from '../App'
import { CadetPage } from '../me/CadetPage'
import { SeniorPage } from '../me/SeniorPage'
import { Oops, reloadForUpdate } from '../shell/Oops'
import { cadetRecord, seniorRecord } from './people'

const show = (el: ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>)
const h1 = () => screen.getAllByRole('heading', { level: 1 })[0]!.textContent
beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response('{"announcements":[]}', { headers: { 'content-type': 'application/json' } }))) })

describe('cadet page', () => {
  it('tells a cadet the one thing to do, and tells a leader what the cadet needs', () => {
    show(<CadetPage r={cadetRecord(true)} />)
    expect(h1()).toBe('Pass your drill test and go up for Cadet Chief Master Sergeant')
    expect(screen.getByRole('heading', { name: 'Yours to finish' })).toBeInTheDocument()
  })
  it('speaks about another cadet in the third person', () => {
    show(<CadetPage r={cadetRecord(false)} />)
    expect(h1()).toBe('Robin needs a drill test to go up for Cadet Chief Master Sergeant')
    expect(screen.queryByText(/\byours?\b/i)).toBeNull()
  })
  it('shows the five powered flights, and past glider flights only in passing', () => {
    show(<CadetPage r={cadetRecord(true)} />)
    expect(screen.getByText(/0 of 5 front-seat flights flown.*Plus 2 glider flights from before CAP ended that program/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Glider' })).toBeNull()
  })
  it('keeps what leaders confirm apart from what the cadet does', () => {
    show(<CadetPage r={cadetRecord(true, [])} />)
    expect(h1()).toBe('You’re ready to go up for Cadet Chief Master Sergeant')
    const review = screen.getByRole('heading', { name: 'At your promotion review' }).closest('div')!
    expect(within(review).getByText('Cadet Oath, from memory')).toBeInTheDocument()
  })
  it('says how old the records are', () => {
    show(<CadetPage r={{ ...cadetRecord(true), asOf: '2026-08-27' }} />)
    expect(screen.getByText(/Anything entered in eServices since then isn’t here yet/)).toBeInTheDocument()
  })
})

describe('senior page', () => {
  it('leads with the most pressing thing and says what to check rather than calling it overdue', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    expect(h1()).toBe('Renew your membership')
    expect(screen.getByText('Check eServices')).toBeInTheDocument()
    expect(screen.queryByText('Overdue')).toBeNull()
  })
  it('tells a new member when the first course is due, not when it runs out', () => {
    const r = seniorRecord(true)
    show(<SeniorPage r={{ ...r, currency: [{ key: 'cadet-protection', label: 'Cadet Protection', state: 'soon', until: '2099-01-30', daysLeft: 38, windowDays: 60, note: 'New members have 60 days from joining', firstTime: true }] }} />)
    expect(screen.getByText('First course due by 30 Jan 2099')).toBeInTheDocument()
  })
  it('says to check a qualification that came due after the records were pulled', () => {
    const r = seniorRecord(true)
    const q = (until: string, achvId: number) => ({ achvId, code: 'MO', name: 'Mission Observer', until, daysLeft: -5, evaluator: false })
    show(<SeniorPage r={{ ...r, asOf: '2026-12-01', es: { ...r.es, expired: [q('2026-12-10', 1), q('2026-11-10', 2)] } }} />)
    expect(screen.getByText(/came due 10 Dec.*check eServices/)).toBeInTheDocument()
    expect(screen.getByText(/expired 10 Nov/)).toBeInTheDocument()
  })
  it('shows a former cadet’s AFA ribbon as earned, not as one to wear', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    const past = screen.getByRole('heading', { name: 'Earned as a cadet' }).closest('div')!
    expect(within(past).getByText(/Air Force Association Award/)).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: '2 ribbons' })).queryByRole('img', { name: /Air Force Association/ })).toBeNull()
  })
  it('names the devices for people who can’t see them', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    expect(screen.getByRole('img', { name: 'Encampment Ribbon, silver clasp, bronze clasp' })).toBeInTheDocument()
  })
  it('never claims a finished-looking qualification is approved', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    expect(screen.getByText(/Every task shows as signed. Check Ops Quals/)).toBeInTheDocument()
  })
  it('explains that Level 2 earns a certificate, not a ribbon', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    expect(screen.getByText('Certificate, no ribbon')).toBeInTheDocument()
  })
})

describe('when something goes wrong', () => {
  it('shows a way forward instead of a blank screen', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = (): never => { throw new Error('boom') }
    show(<Oops><Broken /></Oops>)
    expect(h1()).toBe('Something went wrong on this page')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
  it('reloads once for an update, never in a loop', () => {
    sessionStorage.clear()
    const reload = vi.fn(), real = window.location
    vi.stubGlobal('location', { ...real, reload })
    expect([reloadForUpdate(), reloadForUpdate()]).toEqual([true, false])
    expect(reload).toHaveBeenCalledTimes(1)
    vi.stubGlobal('location', real)
  })
})

describe('specialty tracks', () => {
  it('opens to what is on record, and never calls mentor work missing', () => {
    show(<SeniorPage r={seniorRecord(true)} />)
    const row = screen.getByRole('button', { name: /^Logistics/ })
    expect(row).toHaveTextContent('1 of 2 toward Senior')
    fireEvent.click(row)
    const sheet = screen.getByRole('dialog', { name: /Logistics: Senior rating/ })
    expect(within(sheet).getByText(/^7 months on record/)).toBeInTheDocument()
    expect(within(sheet).getByText('eServices doesn’t keep these, so some may already be done.')).toBeInTheDocument()
    expect(within(sheet).getByRole('link', { name: 'Open the guide' })).toHaveAttribute('href', expect.stringContaining('gocivilairpatrol.com'))
  })
})

describe('signing in', () => {
  it('goes straight to Google and back to the page, once, never in a loop', () => {
    sessionStorage.clear()
    const real = window.location, replace = vi.fn()
    vi.stubGlobal('location', { ...real, pathname: '/unit/490', search: '?sub=1', replace })
    expect([startSignIn(1_000_000), startSignIn(1_030_000), startSignIn(1_070_000)]).toEqual([true, false, true])
    expect(replace).toHaveBeenNthCalledWith(1, '/auth/login?to=%2Funit%2F490%3Fsub%3D1')
    vi.stubGlobal('location', real)
  })
})

describe('accessibility', () => {
  it.each([['cadet', <CadetPage key="c" r={cadetRecord(true)} />], ['another cadet', <CadetPage key="o" r={cadetRecord(false)} />], ['senior', <SeniorPage key="s" r={seniorRecord(true)} />]])('%s page has no axe violations', async (_, el) => {
    const { container } = show(el)
    // Color contrast needs a real browser; scripts/check-pages.mjs covers it.
    const res = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
    expect(res.violations.map(v => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([])
  })
})
