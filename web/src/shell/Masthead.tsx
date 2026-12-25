import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Menu, Search, X } from 'lucide-react'
import type { FoundMember } from '@shared/boardContracts'
import { apiFetch, useMe } from '../api/client'
import { Insignia } from '../art/Insignia'
import { unitName } from '../lib'
import { useUnitId } from '../unit/useBoard'

/** The official white CAP logo, untouched, on Symbol Blue. */
export function Logo() {
  // The public try-it page can't carry the CAP logo, so it goes straight to words.
  const [missing, setMissing] = useState(import.meta.env.MODE === 'preview')
  if (missing) return <span className="logo-words">Civil Air Patrol</span>
  return <img className="logo" src={`${import.meta.env.BASE_URL}brand/logo-white`} width="212" height="44" alt="Civil Air Patrol, U.S. Air Force Auxiliary" onError={() => setMissing(true)} />
}

export function Masthead() {
  const me = useMe()
  const unit = useUnitId()
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => { setOpen(false); setFind(false) }, [pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { e.preventDefault(); setFind(true) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const u = unit === null ? '' : `/unit/${unit}`
  const signedIn = me.data !== undefined
  return (
    <header className="topbar"><div className="masthead">
      <a className="skip" href="#main">Skip to content</a>
      <Link to="/" className="home" aria-label="Readiness Hub, my page"><Logo /><span className="app-name">Readiness Hub</span></Link>
      {signedIn && (
        <>
          <button type="button" className="icon-btn find-btn" onClick={() => setFind(true)} aria-label="Find a member"><Search size={24} aria-hidden /><span>Find a member</span></button>
          <button type="button" className="icon-btn menu-btn" aria-label={open ? 'Close menu' : 'Menu'} aria-expanded={open} aria-controls="nav" onClick={() => setOpen(o => !o)}>{open ? <X size={28} aria-hidden /> : <Menu size={28} aria-hidden />}<span>{open ? 'Close' : 'Menu'}</span></button>
          <nav id="nav" className={open ? 'open' : undefined} aria-label="Main">
            <button type="button" className="nav-find" onClick={() => { setOpen(false); setFind(true) }}><Search size={24} aria-hidden />Find a member</button>
            <NavLink to="/" end>My page</NavLink>
            {u && <><NavLink to={u} end>Squadron</NavLink><NavLink to={`${u}/cadets`}>Cadets</NavLink><NavLink to={`${u}/seniors`}>Seniors</NavLink><NavLink to={`${u}/missions`}>Missions</NavLink><NavLink to={`${u}/staff`}>Staff</NavLink></>}
            <NavLink to="/reports">Reports</NavLink>
            {me.data?.role === 'admin' && <NavLink to="/admin">Admin{(me.data.openNotes ?? 0) > 0 && <span className="badge">{me.data.openNotes}<span className="vh"> new {me.data.openNotes === 1 ? 'note' : 'notes'}</span></span>}</NavLink>}
          </nav>
        </>
      )}
      {find && <Find onClose={() => setFind(false)} />}
    </div></header>
  )
}

/** Type a name or CAP ID, open their page. */
function Find({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [at, setAt] = useState(0)
  const go = useNavigate()
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => { const t = setTimeout(() => { setTerm(q.trim()); setAt(0) }, 160); return () => clearTimeout(t) }, [q])
  const res = useQuery<FoundMember[]>({ queryKey: ['find', term], enabled: term.length > 1, queryFn: () => apiFetch(`/api/find?q=${encodeURIComponent(term)}`), placeholderData: p => p })
  const list = term.length > 1 ? res.data ?? [] : []
  return (
    <dialog ref={ref} className="find" onClose={onClose} aria-label="Find a member" onClick={e => { if (e.target === ref.current) ref.current?.close() }}>
      <form onSubmit={e => { e.preventDefault(); const m = list[at]; if (m) go(`/m/${m.capid}`) }}>
        <label htmlFor="find-q">Find a member</label>
        <input id="find-q" autoFocus autoComplete="off" placeholder="Name or CAP ID" value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(i => Math.min(list.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(i => Math.max(0, i - 1)) } }} />
        <button type="button" className="icon-btn" onClick={() => ref.current?.close()} aria-label="Close"><X size={26} aria-hidden /></button>
      </form>
      <ul>{list.map((m, i) => <li key={m.capid} className={i === at ? 'at' : undefined}><Link to={`/m/${m.capid}`} onClick={() => ref.current?.close()}><Insignia grade={m.grade} /><span><b>{m.grade} {m.name}</b>{unitName(m.unit)}</span></Link></li>)}</ul>
      {term.length > 1 && res.isSuccess && list.length === 0 && <p>No one in the wing matches “{term}”.</p>}
    </dialog>
  )
}
